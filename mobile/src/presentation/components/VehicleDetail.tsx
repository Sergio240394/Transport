import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatAutonomy } from '../../application/format';
import type { HistorySource } from '../../application/useHistory';
import type { ChartPoint, Vehicle } from '../../domain/types';
import { colors } from '../theme';
import Sparkline from './Sparkline';

const RANGES = [
  { label: '15 min', minutes: 15 },
  { label: '1 h', minutes: 60 },
  { label: '6 h', minutes: 360 },
];

interface Props {
  vehicle: Vehicle | undefined;
  series: ChartPoint[];
  source: HistorySource;
  minutes: number;
  isAdmin: boolean;
  onRange: (m: number) => void;
  onClose: () => void;
}

export default function VehicleDetail({ vehicle, series, source, minutes, isAdmin, onRange, onClose }: Props) {
  const { width } = useWindowDimensions();
  const chartW = width - 32 - 20;
  return (
    <Modal visible={!!vehicle} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        {vehicle && (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.head}>
              <View>
                <Text style={styles.title}>{vehicle.name}</Text>
                <Text style={styles.id}>{vehicle.deviceId}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.close}>
                <Text style={styles.closeTxt}>Cerrar</Text>
              </Pressable>
            </View>

            <View style={styles.stats}>
              <Text style={styles.stat}>🌡 {vehicle.temperatureC.toFixed(0)}°C</Text>
              <Text style={[styles.stat, vehicle.fuelAlert && { color: colors.bad }]}>
                {isAdmin ? `⏳ ${formatAutonomy(vehicle.autonomyHours)}` : '🔒 pronóstico: solo admin'}
              </Text>
              <Text style={[styles.badge, source === 'cache' ? styles.cached : styles.liveBadge]}>
                {source === 'cache' ? 'GUARDADO' : 'EN VIVO'}
              </Text>
            </View>

            <View style={styles.ranges}>
              {RANGES.map((r) => (
                <Pressable key={r.minutes} onPress={() => onRange(r.minutes)} style={[styles.range, minutes === r.minutes && styles.rangeOn]}>
                  <Text style={[styles.rangeTxt, minutes === r.minutes && { color: colors.text }]}>{r.label}</Text>
                </Pressable>
              ))}
            </View>

            <Sparkline
              title="Velocidad"
              unit=" km/h"
              color={colors.accent}
              series={series}
              pick={(p) => p.speed}
              min={0}
              current={`${vehicle.speedKmh.toFixed(0)} km/h`}
              width={chartW}
            />
            <Sparkline
              title="Combustible"
              unit="%"
              color={colors.ok}
              series={series}
              pick={(p) => p.fuel}
              min={0}
              max={100}
              current={`${vehicle.fuelPercent.toFixed(1)} %`}
              width={chartW}
            />
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 14 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  id: { color: colors.muted, fontFamily: 'monospace' },
  close: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surface2 },
  closeTxt: { color: colors.text, fontWeight: '700' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stat: { color: colors.text, fontWeight: '700' },
  badge: { marginLeft: 'auto', fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  liveBadge: { color: colors.ok, backgroundColor: 'rgba(52,211,153,0.14)' },
  cached: { color: colors.bad, backgroundColor: 'rgba(248,113,113,0.14)' },
  ranges: { flexDirection: 'row', gap: 8 },
  range: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, backgroundColor: colors.surface },
  rangeOn: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.accent },
  rangeTxt: { color: colors.muted, fontWeight: '700' },
});
