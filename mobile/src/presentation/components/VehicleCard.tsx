import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isStale } from '../../application/fleetState';
import { formatAutonomy, fuelTone, timeAgo } from '../../application/format';
import type { Vehicle } from '../../domain/types';
import { colors } from '../theme';

interface Props {
  vehicle: Vehicle;
  isAdmin: boolean;
  now: number;
  onPress: () => void;
}

const TONE = { ok: colors.ok, warn: colors.warn, bad: colors.bad };

export default function VehicleCard({ vehicle: v, isAdmin, now, onPress }: Props) {
  const stale = isStale(v, now);
  return (
    <Pressable onPress={onPress} style={[styles.card, v.fuelAlert && styles.danger]}>
      <View style={styles.row}>
        <Text style={styles.name}>{v.name}</Text>
        <Text style={[styles.chip, stale ? styles.stale : styles.live]}>{stale ? timeAgo(v.timestamp, now) : '● EN VIVO'}</Text>
      </View>
      <Text style={styles.id}>{v.deviceId}</Text>
      <View style={styles.metrics}>
        <Text style={styles.metric}>{v.speedKmh.toFixed(0)} km/h</Text>
        <Text style={styles.metric}>{v.temperatureC.toFixed(0)}°C</Text>
        <Text style={styles.metric}>⛽ {v.fuelPercent.toFixed(0)}%</Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${Math.max(2, v.fuelPercent)}%`, backgroundColor: TONE[fuelTone(v.fuelPercent)] }]} />
      </View>
      {isAdmin ? (
        <Text style={[styles.auto, v.fuelAlert && { color: colors.bad }]}>
          ⏳ {v.autonomyHours === undefined ? 'Autonomía: calculando…' : `Autonomía ${formatAutonomy(v.autonomyHours)}`}
        </Text>
      ) : (
        <Text style={styles.auto}>Actualizado {timeAgo(v.timestamp, now)}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  danger: { borderColor: colors.bad },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: colors.text, fontWeight: '800', fontSize: 16 },
  id: { color: colors.muted, fontFamily: 'monospace', fontSize: 12, marginTop: -4 },
  chip: { fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, overflow: 'hidden' },
  live: { color: colors.ok, backgroundColor: 'rgba(52,211,153,0.14)' },
  stale: { color: colors.muted, backgroundColor: colors.surface2 },
  metrics: { flexDirection: 'row', gap: 16 },
  metric: { color: colors.muted, fontSize: 13 },
  bar: { height: 6, borderRadius: 99, backgroundColor: colors.surface2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99 },
  auto: { color: colors.muted, fontSize: 13, fontWeight: '600' },
});
