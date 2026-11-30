import { LogOut, Moon, Radio, ShieldCheck, Sun, Truck, User, WifiOff } from 'lucide-react';
import type { ConnectionState, Session } from '../../domain/types';

interface Props {
  session: Session;
  connection: ConnectionState;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: () => void;
}

const LABEL: Record<ConnectionState, string> = {
  connecting: 'Conectando…',
  live: 'En vivo',
  reconnecting: 'Reconectando…',
  offline: 'Sin conexión',
};

const ROLE_LABEL = { ADMIN: 'ADMINISTRADOR', USER: 'OPERADOR', DEVICE: 'DISPOSITIVO' } as const;

export default function Header({ session, connection, theme, onToggleTheme, onLogout }: Props) {
  const isAdmin = session.role === 'ADMIN';
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark">
          <Truck size={18} />
        </span>
        Simon Fleet
      </div>

      <div className="header-right">
        <span className={`pill pill-${connection}`} title="Estado de la conexión en tiempo real">
          {connection === 'offline' ? <WifiOff size={14} /> : <Radio size={14} />}
          {LABEL[connection]}
        </span>

        <button className="icon-btn" onClick={onToggleTheme} aria-label="Cambiar tema" title="Cambiar tema claro/oscuro">
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <div className="user-chip">
          <User size={14} />
          <span>{session.displayName}</span>
          <span className={`role role-${session.role.toLowerCase()}`}>
            {isAdmin && <ShieldCheck size={11} />}
            {ROLE_LABEL[session.role]}
          </span>
        </div>

        <button className="icon-btn" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión">
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}
