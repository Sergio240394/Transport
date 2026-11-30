import { useEffect, useMemo, useRef, useState } from 'react';
import type { Reading, Vehicle } from '../domain/types';
import { appendLive, toSeries, trimToWindow } from './chartSeries';
import type { FleetApi, OfflineCache } from './ports';

export type HistorySource = 'network' | 'cache' | 'none';

/**
 * Historical series for the charts.
 *  1. shows the cached series immediately (works offline)
 *  2. replaces it with the server series when the request succeeds (and re-caches it)
 *  3. keeps appending live WebSocket samples so the chart moves in real time
 */
export function useHistory(
  api: FleetApi,
  cache: OfflineCache,
  ref: string | null,
  minutes: number,
  live: Vehicle | undefined,
) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [source, setSource] = useState<HistorySource>('none');
  const [loading, setLoading] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    if (!ref) return;
    let cancelled = false;
    let gotNetwork = false;
    setReadings([]);
    setSource('none');
    setLoading(true);
    dirty.current = false;

    void cache.loadHistory(ref).then((cached) => {
      if (cancelled || gotNetwork || !cached) return;
      setReadings(cached.readings);
      setSource('cache');
    });

    api
      .history(ref, Math.max(minutes, 1))
      .then((rows) => {
        if (cancelled) return;
        gotNetwork = true;
        setReadings(rows);
        setSource('network');
        void cache.saveHistory(ref, rows);
      })
      .catch(() => undefined) // offline: keep whatever the cache gave us
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [api, cache, ref, minutes]);

  useEffect(() => {
    if (!live || live.ref !== ref) return;
    setReadings((prev) => {
      const next = appendLive(prev, live);
      if (next !== prev) dirty.current = true;
      return next;
    });
  }, [live?.timestamp, live?.ref, ref]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist the live-extended series so an offline reload still shows the latest minutes.
  useEffect(() => {
    if (!ref) return;
    const id = setInterval(() => {
      if (dirty.current) {
        dirty.current = false;
        setReadings((current) => {
          void cache.saveHistory(ref, current);
          return current;
        });
      }
    }, 10_000);
    return () => clearInterval(id);
  }, [cache, ref]);

  const series = useMemo(
    () => toSeries(trimToWindow(readings, minutes, readings.length ? Date.parse(readings[readings.length - 1].timestamp) : 0)),
    [readings, minutes],
  );

  return { series, readings, source, loading };
}
