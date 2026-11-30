import { CloudOff, RefreshCw } from 'lucide-react';
import { timeAgo } from '../../application/format';
import type { ConnectionState } from '../../domain/types';

interface Props {
  connection: ConnectionState;
  fromCache: boolean;
  lastSync: number | null;
  now: number;
  onRetry: () => void;
}

/** Avisa con honestidad cuando lo que se ve son datos en caché y no datos en vivo. */
export default function OfflineBanner({ connection, fromCache, lastSync, now, onRetry }: Props) {
  const down = connection === 'offline' || connection === 'reconnecting';
  if (!down && !fromCache) return null;
  return (
    <div className="banner" role="status">
      <CloudOff size={16} />
      <span>
        {connection === 'offline' ? 'Estás sin conexión.' : 'Conexión perdida, reintentando.'} Mostrando{' '}
        {fromCache ? 'datos guardados' : 'los últimos datos conocidos'}
        {lastSync ? ` (${timeAgo(lastSync, now)})` : ''}.
      </span>
      <button className="btn btn-ghost" onClick={onRetry}>
        <RefreshCw size={13} /> Reintentar
      </button>
    </div>
  );
}
