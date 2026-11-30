import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Path, Stop } from 'react-native-svg';
import type { ChartPoint } from '../../domain/types';
import { colors } from '../theme';

interface Props {
  title: string;
  unit: string;
  color: string;
  series: ChartPoint[];
  pick: (p: ChartPoint) => number;
  current?: string;
  min?: number;
  max?: number;
  width: number;
  height?: number;
}

/** Dependency-light area chart drawn with react-native-svg (no chart library needed on mobile). */
export default function Sparkline({ title, unit, color, series, pick, current, min, max, width, height = 110 }: Props) {
  const pad = 6;
  const values = series.map(pick);
  const lo = min ?? Math.min(...values, 0);
  const hi = max ?? Math.max(...values, lo + 1);
  const span = hi - lo || 1;
  const t0 = series[0]?.t ?? 0;
  const tSpan = (series[series.length - 1]?.t ?? 1) - t0 || 1;

  const pts = series.map((p) => {
    const x = pad + ((p.t - t0) / tSpan) * (width - pad * 2);
    const y = pad + (1 - (pick(p) - lo) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0].toFixed(1)} ${height - pad} L${pts[0][0].toFixed(1)} ${height - pad} Z` : '';
  const gid = `g-${title}`;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.now, { color }]}>{current ?? ''}</Text>
      </View>
      {series.length < 2 ? (
        <View style={[styles.empty, { height }]}>
          <Text style={styles.muted}>Recolectando datos…</Text>
        </View>
      ) : (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.4} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke={colors.border} strokeWidth={1} />
          ))}
          <Path d={area} fill={`url(#${gid})`} />
          <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
        </Svg>
      )}
      <View style={styles.axis}>
        <Text style={styles.muted}>
          {lo.toFixed(0)}
          {unit}
        </Text>
        <Text style={styles.muted}>
          {hi.toFixed(0)}
          {unit}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface2, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  title: { color: colors.muted, fontWeight: '700' },
  now: { fontWeight: '800', fontSize: 15 },
  empty: { alignItems: 'center', justifyContent: 'center' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  muted: { color: colors.muted, fontSize: 11 },
});
