import { describe, expect, it } from 'vitest';
import type { FleetAlert, Vehicle } from '../domain/types';
import { fleetReducer, initialFleetState, isStale, MAX_ALERTS } from './fleetState';

const veh = (ref: string, ts: string, extra: Partial<Vehicle> = {}): Vehicle => ({
  ref,
  deviceId: 'DEV-****-XC54',
  name: 'Truck ' + ref,
  latitude: 4.6,
  longitude: -74,
  speedKmh: 40,
  fuelPercent: 50,
  temperatureC: 90,
  timestamp: ts,
  fuelAlert: false,
  ...extra,
});

const alert = (id: string, createdAt: string): FleetAlert => ({
  id,
  ref: 'a',
  deviceId: 'DEV-A1B2-XC54',
  deviceName: 'Truck a',
  type: 'FUEL_AUTONOMY_LOW',
  severity: 'WARNING',
  message: 'low',
  value: 0.5,
  createdAt,
  acknowledged: false,
});

describe('fleetReducer', () => {
  it('hydrates from cache and flags data as cached', () => {
    const s = fleetReducer(initialFleetState, {
      type: 'hydrate',
      vehicles: [veh('a', '2025-01-01T10:00:00Z')],
      alerts: [],
      savedAt: 123,
    });
    expect(s.fromCache).toBe(true);
    expect(s.lastSync).toBe(123);
    expect(Object.keys(s.vehicles)).toEqual(['a']);
  });

  it('an empty cache does not flag the state as cached', () => {
    const s = fleetReducer(initialFleetState, { type: 'hydrate', vehicles: [], alerts: [], savedAt: null });
    expect(s.fromCache).toBe(false);
  });

  it('cache never overrides fresher live data', () => {
    const live = fleetReducer(initialFleetState, {
      type: 'snapshot',
      vehicles: [veh('a', '2025-01-01T10:00:05Z')],
      alerts: null,
      now: 5,
    });
    const after = fleetReducer(live, {
      type: 'hydrate',
      vehicles: [veh('a', '2025-01-01T09:00:00Z')],
      alerts: [],
      savedAt: 1,
    });
    expect(after).toBe(live);
  });

  it('snapshot replaces vehicles and clears the cached flag', () => {
    const cached = fleetReducer(initialFleetState, {
      type: 'hydrate',
      vehicles: [veh('old', '2025-01-01T09:00:00Z')],
      alerts: [],
      savedAt: 1,
    });
    const s = fleetReducer(cached, { type: 'snapshot', vehicles: [veh('a', '2025-01-01T10:00:00Z')], alerts: [], now: 10 });
    expect(Object.keys(s.vehicles)).toEqual(['a']);
    expect(s.fromCache).toBe(false);
    expect(s.lastSync).toBe(10);
  });

  it('applies live frames and ignores out-of-order ones', () => {
    let s = fleetReducer(initialFleetState, { type: 'vehicle', vehicle: veh('a', '2025-01-01T10:00:10Z', { speedKmh: 60 }), now: 1 });
    s = fleetReducer(s, { type: 'vehicle', vehicle: veh('a', '2025-01-01T10:00:05Z', { speedKmh: 10 }), now: 2 });
    expect(s.vehicles.a.speedKmh).toBe(60);
  });

  it('de-duplicates alerts and keeps newest first', () => {
    let s = fleetReducer(initialFleetState, { type: 'alert', alert: alert('1', '2025-01-01T10:00:00Z') });
    s = fleetReducer(s, { type: 'alert', alert: alert('2', '2025-01-01T11:00:00Z') });
    const again = fleetReducer(s, { type: 'alert', alert: alert('2', '2025-01-01T11:00:00Z') });
    expect(again).toBe(s);
    expect(s.alerts.map((a) => a.id)).toEqual(['2', '1']);
  });

  it('caps the alert list', () => {
    let s = initialFleetState;
    for (let i = 0; i < MAX_ALERTS + 20; i++) {
      s = fleetReducer(s, { type: 'alert', alert: alert(String(i), new Date(i * 1000).toISOString()) });
    }
    expect(s.alerts).toHaveLength(MAX_ALERTS);
  });

  it('acknowledges an alert', () => {
    let s = fleetReducer(initialFleetState, { type: 'alert', alert: alert('1', '2025-01-01T10:00:00Z') });
    s = fleetReducer(s, { type: 'acknowledged', alert: { ...alert('1', '2025-01-01T10:00:00Z'), acknowledged: true } });
    expect(s.alerts[0].acknowledged).toBe(true);
  });
});

describe('isStale', () => {
  it('flags vehicles that stopped reporting', () => {
    const v = veh('a', '2025-01-01T10:00:00Z');
    const t = Date.parse('2025-01-01T10:00:00Z');
    expect(isStale(v, t + 10_000)).toBe(false);
    expect(isStale(v, t + 31_000)).toBe(true);
  });
});
