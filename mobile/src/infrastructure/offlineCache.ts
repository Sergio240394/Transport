import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CachedFleet, CachedHistory, OfflineCache } from '../application/ports';
import type { FleetAlert, Reading, Vehicle } from '../domain/types';

const PREFIX = 'fleet.cache.v1';
const MAX_CACHED_POINTS = 600;

type Store = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem' | 'getAllKeys' | 'multiRemove'>;

/** AsyncStorage cache namespaced per user and wiped on logout (no data bleeds between accounts). */
export class AsyncOfflineCache implements OfflineCache {
  private readonly ns: string;

  constructor(username: string, private readonly store: Store = AsyncStorage) {
    this.ns = `${PREFIX}:${username}`;
  }

  loadFleet() {
    return this.read<CachedFleet>(`${this.ns}:fleet`);
  }
  async saveFleet(vehicles: Vehicle[]) {
    await this.write(`${this.ns}:fleet`, { vehicles, savedAt: Date.now() } satisfies CachedFleet);
  }
  async loadAlerts() {
    return (await this.read<FleetAlert[]>(`${this.ns}:alerts`)) ?? [];
  }
  async saveAlerts(alerts: FleetAlert[]) {
    await this.write(`${this.ns}:alerts`, alerts.slice(0, 100));
  }
  loadHistory(ref: string) {
    return this.read<CachedHistory>(`${this.ns}:h:${ref}`);
  }
  async saveHistory(ref: string, readings: Reading[]) {
    await this.write(`${this.ns}:h:${ref}`, {
      readings: readings.slice(-MAX_CACHED_POINTS),
      savedAt: Date.now(),
    } satisfies CachedHistory);
  }
  async clear() {
    try {
      const keys = await this.store.getAllKeys();
      await this.store.multiRemove(keys.filter((k) => k.startsWith(this.ns)));
    } catch {
      /* ignore */
    }
  }

  private async read<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.store.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  private async write(key: string, value: unknown) {
    try {
      await this.store.setItem(key, JSON.stringify(value));
    } catch {
      /* best effort */
    }
  }
}
