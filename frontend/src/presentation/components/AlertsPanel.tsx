import { BellRing, Check, Flame, Fuel, Lock, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { timeAgo } from '../../application/format';
import type { FleetAlert } from '../../domain/types';

interface Props {
  isAdmin: boolean;
  alerts: FleetAlert[];
  now: number;
  onAcknowledge: (id: string) => Promise<void>;
  onSelect: (ref: string) => void;
}

const SEVERITY = { WARNING: 'ADVERTENCIA', CRITICAL: 'CRÍTICA' } as const;

/** Alertas predictivas. Los usuarios normales ven un bloqueo: el servidor ni siquiera les envía estos datos. */
export default function AlertsPanel({ isAdmin, alerts, now, onAcknowledge, onSelect }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div className="locked">
        <Lock size={28} />
        <h3>Las alertas predictivas son solo para administradores</h3>
        <p className="muted">
          Los pronósticos de autonomía y el historial de alertas son de acceso restringido. Solicita permisos a un
          administrador.
        </p>
      </div>
    );
  }

  if (alerts.length === 0) {
    return (
      <div className="empty">
        <ShieldAlert size={22} /> Sin alertas. Todos los vehículos tienen más de 1 hora de autonomía.
      </div>
    );
  }

  return (
    <ul className="alert-list">
      {alerts.map((a) => (
        <li key={a.id} className={`alert alert-${a.severity.toLowerCase()} ${a.acknowledged ? 'acked' : ''}`}>
          <div className="alert-ico">{a.type === 'FUEL_AUTONOMY_LOW' ? <Fuel size={16} /> : <Flame size={16} />}</div>
          <div className="alert-body" onClick={() => onSelect(a.ref)} role="button" tabIndex={0}>
            <div className="alert-title">
              <strong>{a.deviceName}</strong>
              <span className={`sev sev-${a.severity.toLowerCase()}`}>{SEVERITY[a.severity]}</span>
            </div>
            <div className="mono alert-id">{a.deviceId}</div>
            <div className="alert-msg">{a.message}</div>
            <div className="muted alert-time">{timeAgo(a.createdAt, now)}</div>
          </div>
          {a.acknowledged ? (
            <span className="acked-tag">
              <Check size={13} /> Atendida
            </span>
          ) : (
            <button
              className="btn btn-ghost"
              disabled={busy === a.id}
              onClick={async () => {
                setBusy(a.id);
                try {
                  await onAcknowledge(a.id);
                } finally {
                  setBusy(null);
                }
              }}
            >
              <BellRing size={13} /> Atender
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
