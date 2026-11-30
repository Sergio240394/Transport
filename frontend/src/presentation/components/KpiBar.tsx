import { Bell, Fuel, Gauge, Lock, Truck } from 'lucide-react';
import { isStale } from '../../application/fleetState';
import type { FleetAlert, Vehicle } from '../../domain/types';

interface Props {
  vehicles: Vehicle[];
  alerts: FleetAlert[];
  isAdmin: boolean;
  now: number;
}

export default function KpiBar({ vehicles, alerts, isAdmin, now }: Props) {
  const total = vehicles.length;
  const active = vehicles.filter((v) => !isStale(v, now)).length;
  const avg = (pick: (v: Vehicle) => number) => (total ? vehicles.reduce((s, v) => s + pick(v), 0) / total : 0);
  const open = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="kpis">
      <div className="kpi">
        <Truck size={16} className="kpi-ico" />
        <div className="kpi-v">
          {active}
          <small>/{total}</small>
        </div>
        <div className="kpi-l">Reportando</div>
      </div>
      <div className="kpi">
        <Gauge size={16} className="kpi-ico" />
        <div className="kpi-v">
          {avg((v) => v.speedKmh).toFixed(0)}
          <small> km/h</small>
        </div>
        <div className="kpi-l">Vel. promedio</div>
      </div>
      <div className="kpi">
        <Fuel size={16} className="kpi-ico" />
        <div className="kpi-v">
          {avg((v) => v.fuelPercent).toFixed(0)}
          <small>%</small>
        </div>
        <div className="kpi-l">Comb. promedio</div>
      </div>
      <div className={`kpi ${isAdmin && open > 0 ? 'kpi-alert' : ''}`}>
        {isAdmin ? <Bell size={16} className="kpi-ico" /> : <Lock size={16} className="kpi-ico" />}
        <div className="kpi-v">{isAdmin ? open : '—'}</div>
        <div className="kpi-l">{isAdmin ? 'Alertas abiertas' : 'Alertas: admin'}</div>
      </div>
    </div>
  );
}
