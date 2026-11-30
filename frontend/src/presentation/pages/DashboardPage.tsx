import { Bell, ChevronDown, ChevronUp, Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFleet } from '../../application/useFleet';
import { useHistory } from '../../application/useHistory';
import type { FleetAlert, Session } from '../../domain/types';
import { BrowserOfflineCache } from '../../infrastructure/offlineCache';
import AlertsPanel from '../components/AlertsPanel';
import FleetMap from '../components/FleetMap';
import Header from '../components/Header';
import HistoryCharts from '../components/HistoryCharts';
import KpiBar from '../components/KpiBar';
import OfflineBanner from '../components/OfflineBanner';
import Toasts from '../components/Toasts';
import VehicleList from '../components/VehicleList';
import { useServices } from '../services';

type Theme = 'dark' | 'light';

function loadTheme(): Theme {
  try {
    return localStorage.getItem('fleet.theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function DashboardPage({ session }: { session: Session }) {
  const { api, gateway, auth } = useServices();
  const isAdmin = session.role === 'ADMIN';
  const cache = useMemo(() => new BrowserOfflineCache(session.username), [session.username]);

  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [tab, setTab] = useState<'vehicles' | 'alerts'>('vehicles');
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(15);
  const [toasts, setToasts] = useState<FleetAlert[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [chartsOpen, setChartsOpen] = useState(true);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('fleet.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  const pushToast = useCallback((a: FleetAlert) => {
    setToasts((t) => [a, ...t].slice(0, 4));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== a.id)), 9_000);
  }, []);

  const { state, connection, loading, error, refresh, acknowledge } = useFleet({
    api,
    gateway,
    cache,
    isAdmin,
    onNewAlert: isAdmin ? pushToast : undefined,
  });

  const vehicles = useMemo(
    () => Object.values(state.vehicles).sort((a, b) => a.name.localeCompare(b.name)),
    [state.vehicles],
  );

  useEffect(() => {
    if (!selectedRef && vehicles.length > 0) setSelectedRef(vehicles[0].ref);
  }, [vehicles, selectedRef]);

  const selected = selectedRef ? state.vehicles[selectedRef] : undefined;
  const history = useHistory(api, cache, selectedRef, minutes, selected);
  const openAlerts = state.alerts.filter((a) => !a.acknowledged).length;

  const select = useCallback((ref: string) => {
    setSelectedRef(ref);
    setTab('vehicles');
  }, []);

  const logout = useCallback(async () => {
    gateway.disconnect();
    await cache.clear(); // never leave one user's data behind for the next
    auth.logout();
  }, [gateway, cache, auth]);

  return (
    <div className="app">
      <Header
        session={session}
        connection={connection}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onLogout={logout}
      />

      <OfflineBanner
        connection={connection}
        fromCache={state.fromCache}
        lastSync={state.lastSync}
        now={now}
        onRetry={() => void refresh()}
      />

      <main className="main">
        <aside className="sidebar">
          <KpiBar vehicles={vehicles} alerts={state.alerts} isAdmin={isAdmin} now={now} />

          <div className="tabs">
            <button className={tab === 'vehicles' ? 'on' : ''} onClick={() => setTab('vehicles')}>
              <Truck size={14} /> Vehículos <span className="count">{vehicles.length}</span>
            </button>
            <button className={tab === 'alerts' ? 'on' : ''} onClick={() => setTab('alerts')}>
              <Bell size={14} /> Alertas
              {isAdmin && openAlerts > 0 && <span className="count count-bad">{openAlerts}</span>}
            </button>
          </div>

          <div className="panel scroll">
            {loading && vehicles.length === 0 ? (
              <div className="skeletons">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton" />
                ))}
              </div>
            ) : error && vehicles.length === 0 ? (
              <div className="empty">
                {error}
                <button className="btn btn-ghost" onClick={() => void refresh()}>
                  Reintentar
                </button>
              </div>
            ) : tab === 'vehicles' ? (
              <VehicleList vehicles={vehicles} selectedRef={selectedRef} isAdmin={isAdmin} now={now} onSelect={select} />
            ) : (
              <AlertsPanel
                isAdmin={isAdmin}
                alerts={state.alerts}
                now={now}
                onAcknowledge={acknowledge}
                onSelect={select}
              />
            )}
          </div>
        </aside>

        <section className="content">
          <div className="panel map-wrap">
            <FleetMap
              vehicles={vehicles}
              selectedRef={selectedRef}
              trail={history.readings}
              theme={theme}
              now={now}
              onSelect={select}
            />
            <div className="map-legend">
              <span>
                <i className="lg lg-live" /> En vivo
              </span>
              <span>
                <i className="lg lg-stale" /> Sin señal
              </span>
              {isAdmin && (
                <span>
                  <i className="lg lg-alert" /> Alerta de combustible
                </span>
              )}
            </div>
          </div>

          <div className={`panel charts-dock ${chartsOpen ? '' : 'collapsed'}`}>
            <button className="dock-toggle" onClick={() => setChartsOpen((o) => !o)}>
              {chartsOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              {chartsOpen ? 'Ocultar gráficos' : 'Ver gráficos'}
              {!chartsOpen && selected ? ` · ${selected.name}` : ''}
            </button>
            <HistoryCharts
              vehicle={selected}
              series={history.series}
              source={history.source}
              loading={history.loading}
              minutes={minutes}
              isAdmin={isAdmin}
              onRange={setMinutes}
            />
          </div>
        </section>
      </main>

      <Toasts
        toasts={toasts}
        onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))}
        onOpen={(ref) => {
          select(ref);
          setToasts([]);
        }}
      />
    </div>
  );
}
