import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ConnectionState, FleetAlert } from '../domain/types';
import { fleetReducer, initialFleetState } from './fleetState';
import type { FleetApi, OfflineCache, RealtimeGateway } from './ports';

interface Options {
  api: FleetApi;
  gateway: RealtimeGateway;
  cache: OfflineCache;
  isAdmin: boolean;
  onNewAlert?: (a: FleetAlert) => void;
}

/**
 * Live fleet state.
 *   boot     : paint instantly from the offline cache (marked as stale), then fetch a fresh snapshot
 *   runtime  : WebSocket frames update the state incrementally
 *   reconnect: every time the socket (re)connects we re-fetch a snapshot to fill any gap
 *   persist  : state is written back to the cache (debounced) so the next offline boot is current
 */
export function useFleet({ api, gateway, cache, isAdmin, onNewAlert }: Options) {
  const [state, dispatch] = useReducer(fleetReducer, initialFleetState);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const alertCb = useRef(onNewAlert);
  alertCb.current = onNewAlert;

  const refresh = useCallback(async () => {
    try {
      const [vehicles, alerts] = await Promise.all([api.fleet(), isAdmin ? api.alerts() : Promise.resolve(null)]);
      dispatch({ type: 'snapshot', vehicles, alerts, now: Date.now() });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos');
    } finally {
      setLoading(false);
    }
  }, [api, isAdmin]);

  useEffect(() => {
    const cached = cache.loadFleet();
    dispatch({
      type: 'hydrate',
      vehicles: cached?.vehicles ?? [],
      alerts: isAdmin ? cache.loadAlerts() : [],
      savedAt: cached?.savedAt ?? null,
    });
    if (cached) setLoading(false);
    void refresh();

    gateway.connect(
      (event) => {
        if (event.type === 'vehicle') dispatch({ type: 'vehicle', vehicle: event.data, now: Date.now() });
        else if (event.type === 'alert') {
          dispatch({ type: 'alert', alert: event.data });
          alertCb.current?.(event.data);
        }
      },
      (s) => {
        setConnection(s);
        if (s === 'live') void refresh();
      },
    );
    return () => gateway.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced persistence for offline use.
  useEffect(() => {
    if (state.fromCache || state.lastSync === null) return;
    const id = setTimeout(() => {
      cache.saveFleet(Object.values(state.vehicles));
      if (isAdmin) cache.saveAlerts(state.alerts);
    }, 2_000);
    return () => clearTimeout(id);
  }, [state, cache, isAdmin]);

  const acknowledge = useCallback(
    async (id: string) => {
      const updated = await api.acknowledge(id);
      dispatch({ type: 'acknowledged', alert: updated });
    },
    [api],
  );

  return { state, connection, loading, error, refresh, acknowledge };
}
