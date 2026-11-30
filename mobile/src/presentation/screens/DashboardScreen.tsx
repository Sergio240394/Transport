import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isStale } from '../../application/fleetState';
import { timeAgo } from '../../application/format';
import { useFleet } from '../../application/useFleet';
import { useHistory } from '../../application/useHistory';
import type { FleetAlert, Session } from '../../domain/types';
import type { HttpFleetApi } from '../../infrastructure/httpFleetApi';
import { AsyncOfflineCache } from '../../infrastructure/offlineCache';
import { AsyncPendingQueue } from '../../infrastructure/pendingQueue';
import { notifyLocally, registerForPush } from '../../infrastructure/push';
import type { SessionManager } from '../../infrastructure/sessionManager';
import type { WsGateway } from '../../infrastructure/wsGateway';
import VehicleCard from '../components/VehicleCard';
import VehicleDetail from '../components/VehicleDetail';
import { colors } from '../theme';

interface Props {
  session: Session;
  auth: SessionManager;
  api: HttpFleetApi;
  gateway: WsGateway;
}

type Tab = 'map' | 'fleet' | 'alerts';

const CONNECTION_LABEL = { connecting: 'Conectando…', live: 'En vivo', reconnecting: 'Reconectando…', offline: 'Sin conexión' } as const;
const ROLE_LABEL = { ADMIN: 'ADMINISTRADOR', USER: 'OPERADOR', DEVICE: 'DISPOSITIVO' } as const;

export default function DashboardScreen({ session, auth, api, gateway }: Props) {
  const isAdmin = session.role === 'ADMIN';
  const cache = useMemo(() => new AsyncOfflineCache(session.username), [session.username]);
  const queue = useMemo(() => new AsyncPendingQueue(session.username), [session.username]);

  const [tab, setTab] = useState<Tab>('map');
  const [selected, setSelected] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(15);
  const [now, setNow] = useState(Date.now());
  const pushRegistered = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  // Push notifications are an admin feature (alerts are admin-only).
  useEffect(() => {
    if (!isAdmin) return;
    void registerForPush().then(async (token) => {
      if (!token) return;
      try {
        await api.registerPushToken(token);
        pushRegistered.current = true;
      } catch {
        /* retried on next launch */
      }
    });
  }, [isAdmin, api]);

  const onNewAlert = useCallback((a: FleetAlert) => {
    // When remote push is active the OS already shows it; otherwise raise a local notification.
    if (!pushRegistered.current) void notifyLocally(a);
  }, []);

  const { state, connection, loading, pending, refresh, acknowledge } = useFleet({
    api,
    gateway,
    cache,
    queue,
    isAdmin,
    onNewAlert: isAdmin ? onNewAlert : undefined,
  });

  const vehicles = useMemo(() => Object.values(state.vehicles).sort((a, b) => a.name.localeCompare(b.name)), [state.vehicles]);
  const selectedVehicle = selected ? state.vehicles[selected] : undefined;
  const history = useHistory(api, cache, selected, minutes, selectedVehicle);
  const open = state.alerts.filter((a) => !a.acknowledged).length;

  const logout = async () => {
    gateway.disconnect();
    await Promise.all([cache.clear(), queue.clear()]);
    await auth.logout();
  };

  const offline = connection === 'offline' || connection === 'reconnecting';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>🚚 Simon Fleet</Text>
          <Text style={styles.sub}>
            {session.displayName} · {ROLE_LABEL[session.role]}
          </Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={[styles.pill, connection === 'live' ? styles.pillOk : offline ? styles.pillBad : styles.pillWarn]}>
            {CONNECTION_LABEL[connection]}
          </Text>
          <Pressable onPress={logout} style={styles.logout}>
            <Text style={styles.logoutTxt}>Salir</Text>
          </Pressable>
        </View>
      </View>

      {(offline || state.fromCache || pending > 0) && (
        <Pressable style={styles.banner} onPress={() => void refresh()}>
          <Text style={styles.bannerTxt}>
            {offline ? 'Sin conexión — ' : ''}mostrando {state.fromCache ? 'datos guardados' : 'los últimos datos conocidos'}
            {state.lastSync ? ` (${timeAgo(state.lastSync, now)})` : ''}
            {pending > 0 ? ` · ${pending} acción(es) se enviarán al volver la conexión` : ''} · toca para reintentar
          </Text>
        </Pressable>
      )}

      <View style={styles.kpis}>
        <Kpi label="Reportando" value={`${vehicles.filter((v) => !isStale(v, now)).length}/${vehicles.length}`} />
        <Kpi
          label="Comb. promedio"
          value={`${vehicles.length ? Math.round(vehicles.reduce((s, v) => s + v.fuelPercent, 0) / vehicles.length) : 0}%`}
        />
        <Kpi label={isAdmin ? 'Alertas abiertas' : 'Alertas'} value={isAdmin ? String(open) : '🔒'} danger={isAdmin && open > 0} />
      </View>

      <View style={styles.content}>
        {loading && vehicles.length === 0 ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : tab === 'map' ? (
          <MapView
            style={StyleSheet.absoluteFill}
            provider={PROVIDER_DEFAULT}
            userInterfaceStyle="light"
            initialRegion={{ latitude: 4.65, longitude: -74.08, latitudeDelta: 0.25, longitudeDelta: 0.25 }}
          >
            {vehicles.map((v) => (
              <Marker
                key={v.ref}
                coordinate={{ latitude: v.latitude, longitude: v.longitude }}
                title={v.name}
                description={`${v.deviceId} · ${v.speedKmh.toFixed(0)} km/h · ⛽ ${v.fuelPercent.toFixed(0)}%`}
                pinColor={v.fuelAlert ? colors.bad : isStale(v, now) ? '#64748b' : colors.accent}
                onCalloutPress={() => setSelected(v.ref)}
                onPress={() => undefined}
              />
            ))}
          </MapView>
        ) : tab === 'fleet' ? (
          <FlatList
            data={vehicles}
            keyExtractor={(v) => v.ref}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            renderItem={({ item }) => <VehicleCard vehicle={item} isAdmin={isAdmin} now={now} onPress={() => setSelected(item.ref)} />}
            ListEmptyComponent={<Text style={styles.empty}>Esperando que los vehículos reporten…</Text>}
            onRefresh={() => void refresh()}
            refreshing={false}
          />
        ) : isAdmin ? (
          <FlatList
            data={state.alerts}
            keyExtractor={(a) => a.id}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            ListEmptyComponent={<Text style={styles.empty}>Sin alertas. Todos los vehículos tienen más de 1 h de autonomía.</Text>}
            renderItem={({ item: a }) => (
              <View style={[styles.alert, a.severity === 'CRITICAL' ? styles.alertCrit : styles.alertWarn, a.acknowledged && { opacity: 0.55 }]}>
                <Pressable style={{ flex: 1 }} onPress={() => setSelected(a.ref)}>
                  <Text style={styles.alertTitle}>
                    {a.deviceName} <Text style={styles.sev}>{a.severity === 'CRITICAL' ? 'CRÍTICA' : 'ADVERTENCIA'}</Text>
                  </Text>
                  <Text style={styles.alertId}>{a.deviceId}</Text>
                  <Text style={styles.alertMsg}>{a.message}</Text>
                  <Text style={styles.alertTime}>{timeAgo(a.createdAt, now)}</Text>
                </Pressable>
                {a.acknowledged ? (
                  <Text style={styles.ack}>✓ Atendida</Text>
                ) : (
                  <Pressable style={styles.ackBtn} onPress={() => void acknowledge(a).catch(() => undefined)}>
                    <Text style={styles.ackBtnTxt}>Atender</Text>
                  </Pressable>
                )}
              </View>
            )}
          />
        ) : (
          <View style={styles.locked}>
            <Text style={{ fontSize: 34 }}>🔒</Text>
            <Text style={styles.lockedTitle}>Las alertas predictivas son solo para administradores</Text>
            <Text style={styles.empty}>Los pronósticos de autonomía son de acceso restringido.</Text>
          </View>
        )}
      </View>

      <View style={styles.tabbar}>
        {(['map', 'fleet', 'alerts'] as Tab[]).map((t) => (
          <Pressable key={t} style={styles.tab} onPress={() => setTab(t)}>
            <Text style={[styles.tabTxt, tab === t && styles.tabOn]}>
              {t === 'map' ? '🗺 Mapa' : t === 'fleet' ? '🚚 Flota' : `🔔 Alertas${isAdmin && open ? ` (${open})` : ''}`}
            </Text>
          </Pressable>
        ))}
      </View>

      <VehicleDetail
        vehicle={selectedVehicle}
        series={history.series}
        source={history.source}
        minutes={minutes}
        isAdmin={isAdmin}
        onRange={setMinutes}
        onClose={() => setSelected(null)}
      />
    </SafeAreaView>
  );
}

function Kpi({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={[styles.kpi, danger && { borderColor: colors.bad }]}>
      <Text style={[styles.kpiV, danger && { color: colors.bad }]}>{value}</Text>
      <Text style={styles.kpiL}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  brand: { color: colors.text, fontWeight: '800', fontSize: 18 },
  sub: { color: colors.muted, fontSize: 12 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { fontSize: 11, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, overflow: 'hidden' },
  pillOk: { color: colors.ok, backgroundColor: 'rgba(52,211,153,0.14)' },
  pillWarn: { color: colors.warn, backgroundColor: 'rgba(251,191,36,0.14)' },
  pillBad: { color: colors.bad, backgroundColor: 'rgba(248,113,113,0.14)' },
  logout: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.surface2 },
  logoutTxt: { color: colors.text, fontSize: 12, fontWeight: '700' },
  banner: { backgroundColor: 'rgba(251,191,36,0.16)', paddingHorizontal: 16, paddingVertical: 8 },
  bannerTxt: { color: colors.text, fontSize: 12 },
  kpis: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  kpi: { flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: colors.border },
  kpiV: { color: colors.text, fontWeight: '800', fontSize: 20 },
  kpiL: { color: colors.muted, fontSize: 11 },
  content: { flex: 1 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24, paddingHorizontal: 24 },
  tabbar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, paddingBottom: 14 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  tabTxt: { color: colors.muted, fontWeight: '700' },
  tabOn: { color: colors.accent },
  alert: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4 },
  alertCrit: { borderLeftColor: colors.bad },
  alertWarn: { borderLeftColor: colors.warn },
  alertTitle: { color: colors.text, fontWeight: '800' },
  sev: { color: colors.warn, fontSize: 11 },
  alertId: { color: colors.muted, fontFamily: 'monospace', fontSize: 11 },
  alertMsg: { color: colors.text, marginTop: 4 },
  alertTime: { color: colors.muted, fontSize: 11, marginTop: 2 },
  ack: { color: colors.ok, fontWeight: '700' },
  ackBtn: { backgroundColor: colors.surface2, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  ackBtnTxt: { color: colors.text, fontWeight: '700' },
  locked: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  lockedTitle: { color: colors.text, fontWeight: '800', fontSize: 16 },
});
