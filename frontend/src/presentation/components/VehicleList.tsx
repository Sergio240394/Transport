import { Clock, Fuel, Gauge, Hourglass, Thermometer } from 'lucide-react';
import { isStale } from '../../application/fleetState';
import { formatAutonomy, fuelTone, timeAgo } from '../../application/format';
import type { Vehicle } from '../../domain/types';

interface Props {
  vehicles: Vehicle[];
  selectedRef: string | null;
  isAdmin: boolean;
  now: number;
  onSelect: (ref: string) => void;
}

export default function VehicleList({ vehicles, selectedRef, isAdmin, now, onSelect }: Props) {
  if (vehicles.length === 0) {
    return <div className="empty">Esperando que los vehículos reporten…</div>;
  }
  return (
    <ul className="veh-list">
      {vehicles.map((v) => {
        const stale = isStale(v, now);
        return (
          <li key={v.ref}>
            <button
              className={`veh-card ${selectedRef === v.ref ? 'selected' : ''} ${v.fuelAlert ? 'danger' : ''}`}
              onClick={() => onSelect(v.ref)}
            >
              <div className="veh-top">
                <span className="veh-name">{v.name}</span>
                <span className={`chip ${stale ? 'chip-stale' : 'chip-live'}`}>
                  <span className="dot-sm" />
                  {stale ? timeAgo(v.timestamp, now) : 'En vivo'}
                </span>
              </div>
              <div className="mono veh-id">{v.deviceId}</div>

              <div className="veh-metrics">
                <span>
                  <Gauge size={13} /> {v.speedKmh.toFixed(0)} km/h
                </span>
                <span>
                  <Thermometer size={13} /> {v.temperatureC.toFixed(0)}°C
                </span>
                <span>
                  <Fuel size={13} /> {v.fuelPercent.toFixed(0)}%
                </span>
              </div>

              <div className={`bar bar-${fuelTone(v.fuelPercent)}`}>
                <i style={{ width: `${Math.max(2, v.fuelPercent)}%` }} />
              </div>

              {isAdmin && (
                <div className={`autonomy ${v.fuelAlert ? 'autonomy-bad' : ''}`}>
                  <Hourglass size={13} />
                  {v.autonomyHours === undefined
                    ? 'Autonomía: calculando…'
                    : `Autonomía ${formatAutonomy(v.autonomyHours)}`}
                  {v.consumptionPctPerHour !== undefined && (
                    <span className="muted"> · {v.consumptionPctPerHour.toFixed(1)}%/h</span>
                  )}
                </div>
              )}
              {!isAdmin && (
                <div className="autonomy muted">
                  <Clock size={13} /> Actualizado {timeAgo(v.timestamp, now)}
                </div>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
