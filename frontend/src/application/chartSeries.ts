import type { ChartPoint, Reading, Vehicle } from '../domain/types';

export const MAX_POINTS = 600;

export function toPoint(r: Pick<Reading, 'timestamp' | 'speedKmh' | 'fuelPercent' | 'temperatureC'>): ChartPoint {
  return { t: Date.parse(r.timestamp), speed: r.speedKmh, fuel: r.fuelPercent, temp: r.temperatureC };
}

export function toSeries(readings: Reading[]): ChartPoint[] {
  return readings.map(toPoint).sort((a, b) => a.t - b.t);
}

export function vehicleToReading(v: Vehicle): Reading {
  return {
    timestamp: v.timestamp,
    latitude: v.latitude,
    longitude: v.longitude,
    speedKmh: v.speedKmh,
    fuelPercent: v.fuelPercent,
    temperatureC: v.temperatureC,
  };
}

/** Appends a live sample keeping the series ordered, de-duplicated and bounded. */
export function appendLive(readings: Reading[], v: Vehicle, max = MAX_POINTS): Reading[] {
  const last = readings[readings.length - 1];
  if (last && Date.parse(v.timestamp) <= Date.parse(last.timestamp)) return readings;
  const next = [...readings, vehicleToReading(v)];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Keeps only readings inside the visible window. */
export function trimToWindow(readings: Reading[], minutes: number, now: number): Reading[] {
  const from = now - minutes * 60_000;
  return readings.filter((r) => Date.parse(r.timestamp) >= from);
}
