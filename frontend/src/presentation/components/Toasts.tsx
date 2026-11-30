import { AlertTriangle, X } from 'lucide-react';
import type { FleetAlert } from '../../domain/types';

interface Props {
  toasts: FleetAlert[];
  onDismiss: (id: string) => void;
  onOpen: (ref: string) => void;
}

export default function Toasts({ toasts, onDismiss, onOpen }: Props) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.severity.toLowerCase()}`}>
          <AlertTriangle size={18} />
          <div className="toast-body" onClick={() => onOpen(t.ref)} role="button" tabIndex={0}>
            <strong>{t.deviceName}</strong>
            <span>{t.message}</span>
          </div>
          <button className="icon-btn" onClick={() => onDismiss(t.id)} aria-label="Cerrar aviso">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
