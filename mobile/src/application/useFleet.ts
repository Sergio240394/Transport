import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ConnectionState, FleetAlert } from '../domain/types';
import { fleetReducer, initialFleetState } from './fleetState';
import type { FleetApi, OfflineCache, PendingQueue, RealtimeGateway } from './ports';

interface Options {
  api: FleetApi;
  gateway: RealtimeGateway;
  cache: OfflineCache;
  queue: PendingQueue;
  isAdmin: boolean;
  onNewAlert?: (a: FleetAlert) => void;
}

/**
 * Same strategy as the web dashboard, plus an offline write queue:
 *  boot: cache first -> network snapshot;  live: WebSocket frames;  reconnect: flush queued acks, then re-sync.
 */
export function useFleet({ api, gateway, cache, queue, isAdmin, onNewAlert }: Options) {
  const [state, dispatch] = useReducer(fleetReducer, initialFleetState);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(0);
  const alertCb = useRef(onNewAlert);
  alertCb.current = onNewAlert;

  const refresh = useCallback(async () => {
    try {
      const flushed = await queue.flush(api); // push offline actions first so the snapshot reflects them
      if (flushed > 0) setPending(await queue.size());
      const [vehicles, alerts] = await Promise.all([api.fleet(), isAdmin ? api.alerts() : Promise.resolve(null)]);
      dispatch({ type: 'snapshot', vehicles, alerts, now: Date.now() });
    } catch {
      /* offline: keep what we have */
    } finally {
      setLoading(false);
      setPending(await queue.size());
    }
  }, [api, queue, isAdmin]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [cached, alerts] = await Promise.all([cache.loadFleet(), isAdmin ? cache.loadAlerts() : Promise.resolve([])]);
      if (!alive) return;
      dispatch({ type: 'hydrate', vehicles: cached?.vehicles ?? [], alerts, savedAt: cached?.savedAt ?? null });
      if (cached) setLoading(false);
      setPending(await queue.size());
      void refresh();
    })();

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
    return () => {
      alive = false;
      gateway.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state.fromCache || state.lastSync === null) return;
    const id = setTimeout(() => {
      void cache.saveFleet(Object.values(state.vehicles));
      if (isAdmin) void cache.saveAlerts(state.alerts);
    }, 2_000);
    return () => clearTimeout(id);
  }, [state, cache, isAdmin]);

  /** Optimistic acknowledge: the UI updates immediately; if offline the action is queued for later sync. */
  const acknowledge = useCallback(
    async (alert: FleetAlert) => {
      dispatch({ type: 'acknowledged', alert: { ...alert, acknowledged: true } });
      try {
        const updated = await api.acknowledge(alert.id);
        dispatch({ type: 'acknowledged', alert: updated });
      } catch (e) {
        if (e instanceof Error && 'status' in e) {
          // server rejected: revert
          dispatch({ type: 'acknowledged', alert });
          throw e;
        }
        await queue.enqueue({ type: 'ack', alertId: alert.id, queuedAt: Date.now() });
        setPending(await queue.size());
      }
    },
    [api, queue],
  );

  return { state, connection, loading, pending, refresh, acknowledge };
}
