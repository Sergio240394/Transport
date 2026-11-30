import { Database, Fuel, Gauge, Hourglass, Lock, Radio, Thermometer } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HistorySource } from '../../application/useHistory';
import { formatAutonomy } from '../../application/format';
import type { ChartPoint, Vehicle } from '../../domain/types';

export const RANGES = [
  { label: '15 min', minutes: 15 },
  { label: '1 h', minutes: 60 },
  { label: '6 h', minutes: 360 },
  { label: '24 h', minutes: 1440 },
];

interface Props {
  vehicle: Vehicle | undefined;
  series: ChartPoint[];
  source: HistorySource;
  loading: boolean;
  minutes: number;
  isAdmin: boolean;
  onRange: (m: number) => void;
}

const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtTimeFull = (t: number) => new Date(t).toLocaleTimeString();

function ChartCard(props: {
  title: string;
  icon: React.ReactNode;
  unit: string;
  color: string;
  dataKey: 'speed' | 'fuel';
  series: ChartPoint[];
  domain: [number | string, number | string];
  now?: string;
  threshold?: number;
}) {
  const { title, icon, unit, color, dataKey, series, domain, now, threshold } = props;
  const gid = `grad-${dataKey}`;
  return (
    <div className="chart-card">
      <div className="chart-head">
        <span className="chart-title">
          {icon} {title}
        </span>
        <span className="chart-now" style={{ color }}>
          {now}
        </span>
      </div>
      <div className="chart-body">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.45} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="currentColor" strokeOpacity={0.09} vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={fmtTime}
              tick={{ fill: 'currentColor', fontSize: 11, opacity: 0.6 }}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              domain={domain}
              tick={{ fill: 'currentColor', fontSize: 11, opacity: 0.6 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: color, strokeOpacity: 0.4 }}
              contentStyle={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                color: 'var(--text)',
                fontSize: 12,
              }}
              labelFormatter={(t) => fmtTimeFull(Number(t))}
              formatter={(v) => [`${Number(v).toFixed(1)} ${unit}`, title]}
            />
            {threshold !== undefined && (
              <ReferenceLine y={threshold} stroke="#f87171" strokeDasharray="4 4" strokeOpacity={0.7} />
            )}
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gid})`}
              isAnimationActive={false}
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function HistoryCharts({ vehicle, series, source, loading, minutes, isAdmin, onRange }: Props) {
  if (!vehicle) return <div className="empty">Selecciona un vehículo para ver su historial.</div>;
  return (
    <div className="detail">
      <div className="detail-head">
        <div>
          <h3>{vehicle.name}</h3>
          <div className="mono muted">{vehicle.deviceId}</div>
        </div>

        <div className="detail-stats">
          <span>
            <Thermometer size={14} /> {vehicle.temperatureC.toFixed(0)}°C
          </span>
          {isAdmin ? (
            <span className={vehicle.fuelAlert ? 'text-bad' : ''}>
              <Hourglass size={14} /> {formatAutonomy(vehicle.autonomyHours)}
            </span>
          ) : (
            <span className="muted" title="Los datos predictivos son solo para administradores">
              <Lock size={13} /> pronóstico
            </span>
          )}
        </div>

        <div className="detail-tools">
          <span className={`pill ${source === 'cache' ? 'pill-offline' : 'pill-live'}`}>
            {source === 'cache' ? <Database size={13} /> : <Radio size={13} />}
            {source === 'cache' ? 'Guardado' : loading && source === 'none' ? 'Cargando…' : 'En vivo'}
          </span>
          <div className="seg">
            {RANGES.map((r) => (
              <button key={r.minutes} className={minutes === r.minutes ? 'on' : ''} onClick={() => onRange(r.minutes)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="charts">
        <ChartCard
          title="Velocidad"
          icon={<Gauge size={14} />}
          unit="km/h"
          color="#0d9488"
          dataKey="speed"
          series={series}
          domain={[0, 'auto']}
          now={`${vehicle.speedKmh.toFixed(0)} km/h`}
        />
        <ChartCard
          title="Combustible"
          icon={<Fuel size={14} />}
          unit="%"
          color="#22c55e"
          dataKey="fuel"
          series={series}
          domain={[0, 100]}
          now={`${vehicle.fuelPercent.toFixed(1)} %`}
          threshold={isAdmin && vehicle.consumptionPctPerHour ? vehicle.consumptionPctPerHour : undefined}
        />
      </div>
      {isAdmin && vehicle.consumptionPctPerHour !== undefined && (
        <div className="chart-foot muted">
          Línea punteada = nivel de combustible equivalente a 1 hora de autonomía con el consumo actual (
          {vehicle.consumptionPctPerHour.toFixed(1)} %/h). Por debajo de ella se dispara la alerta predictiva.
        </div>
      )}
    </div>
  );
}
