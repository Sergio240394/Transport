import { describe, expect, it } from 'vitest';
import type { Reading, Vehicle } from '../domain/types';
import { appendLive, MAX_POINTS, toSeries, trimToWindow } from './chartSeries';

const reading = (ts: string, fuel = 50): Reading => ({
  timestamp: ts,
  latitude: 4.6,
  longitude: -74,
  speedKmh: 30,
  fuelPercent: fuel,
  temperatureC: 90,
});

const vehicle = (ts: string): Vehicle => ({
  ref: 'a',
  deviceId: 'DEV-****-XC54',
  name: 'T',
  latitude: 4.6,
  longitude: -74,
  speedKmh: 55,
  fuelPercent: 40,
  temperatureC: 91,
  timestamp: ts,
  fuelAlert: false,
});

describe('chartSeries', () => {
  it('sorts readings chronologically', () => {
    const s = toSeries([reading('2025-01-01T10:00:10Z'), reading('2025-01-01T10:00:00Z')]);
    expect(s[0].t).toBeLessThan(s[1].t);
  });

  it('appends newer live samples', () => {
    const r = appendLive([reading('2025-01-01T10:00:00Z')], vehicle('2025-01-01T10:00:02Z'));
    expect(r).toHaveLength(2);
    expect(r[1].speedKmh).toBe(55);
  });

  it('ignores duplicate or older live samples', () => {
    const base = [reading('2025-01-01T10:00:02Z')];
    expect(appendLive(base, vehicle('2025-01-01T10:00:02Z'))).toBe(base);
    expect(appendLive(base, vehicle('2025-01-01T10:00:01Z'))).toBe(base);
  });

  it('bounds the number of points', () => {
    let r: Reading[] = [];
    for (let i = 0; i < MAX_POINTS + 10; i++) r = appendLive(r, vehicle(new Date(1_700_000_000_000 + i * 1000).toISOString()));
    expect(r).toHaveLength(MAX_POINTS);
  });

  it('trims to the visible window', () => {
    const now = Date.parse('2025-01-01T10:30:00Z');
    const r = trimToWindow([reading('2025-01-01T10:00:00Z'), reading('2025-01-01T10:25:00Z')], 15, now);
    expect(r).toHaveLength(1);
  });
});
