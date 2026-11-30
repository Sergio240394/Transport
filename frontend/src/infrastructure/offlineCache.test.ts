import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../domain/types';
import { BrowserOfflineCache } from './offlineCache';

class FakeStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const v: Vehicle = {
  ref: 'a',
  deviceId: 'DEV-A1B2-XC54',
  name: 'T',
  latitude: 1,
  longitude: 2,
  speedKmh: 3,
  fuelPercent: 4,
  temperatureC: 5,
  timestamp: '2025-01-01T10:00:00Z',
  fuelAlert: false,
};

describe('BrowserOfflineCache', () => {
  it('round-trips the fleet snapshot', () => {
    const cache = new BrowserOfflineCache('admin', new FakeStorage(), undefined);
    expect(cache.loadFleet()).toBeNull();
    cache.saveFleet([v]);
    const loaded = cache.loadFleet();
    expect(loaded?.vehicles[0].deviceId).toBe('DEV-A1B2-XC54');
    expect(loaded?.savedAt).toBeGreaterThan(0);
  });

  it('isolates data between users (admin data never leaks to another account)', () => {
    const storage = new FakeStorage();
    new BrowserOfflineCache('admin', storage, undefined).saveFleet([v]);
    expect(new BrowserOfflineCache('operator', storage, undefined).loadFleet()).toBeNull();
  });

  it('clear() wipes the user data', async () => {
    const storage = new FakeStorage();
    const cache = new BrowserOfflineCache('admin', storage, undefined);
    cache.saveFleet([v]);
    cache.saveAlerts([]);
    await cache.clear();
    expect(cache.loadFleet()).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('survives corrupted storage and missing IndexedDB', async () => {
    const storage = new FakeStorage();
    storage.setItem('fleet.cache.v1:admin:fleet', '{not json');
    const cache = new BrowserOfflineCache('admin', storage, undefined);
    expect(cache.loadFleet()).toBeNull();
    expect(await cache.loadHistory('a')).toBeNull();
    await expect(cache.saveHistory('a', [])).resolves.toBeUndefined();
  });

  it('survives a storage that throws (quota / private mode)', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    const cache = new BrowserOfflineCache('admin', broken, undefined);
    expect(() => cache.saveFleet([v])).not.toThrow();
    expect(cache.loadFleet()).toBeNull();
  });
});
