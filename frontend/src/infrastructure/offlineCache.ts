import type { CachedFleet, CachedHistory, OfflineCache } from '../application/ports';
import type { FleetAlert, Reading, Vehicle } from '../domain/types';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'fleet.cache.v1';
const DB_NAME = 'fleet-offline';
const STORE = 'history';
const MAX_CACHED_POINTS = 600;

/**
 * Two-tier offline cache, always namespaced by user:
 *  - localStorage: small, synchronous, instantly available at boot  -> fleet snapshot + alerts
 *  - IndexedDB:    larger, asynchronous                              -> per-vehicle history series
 *
 * Namespacing by username matters for privacy: an admin's cache (real device ids, predictions) is never
 * readable by another account on the same browser, and everything is wiped on logout.
 */
export class BrowserOfflineCache implements OfflineCache {
  private readonly ns: string;

  constructor(
    username: string,
    private readonly storage: KeyValueStorage = localStorage,
    private readonly idb: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB,
  ) {
    this.ns = `${PREFIX}:${username}`;
  }

  loadFleet(): CachedFleet | null {
    return this.read<CachedFleet>(`${this.ns}:fleet`);
  }

  saveFleet(vehicles: Vehicle[]): void {
    this.write(`${this.ns}:fleet`, { vehicles, savedAt: Date.now() } satisfies CachedFleet);
  }

  loadAlerts(): FleetAlert[] {
    return this.read<FleetAlert[]>(`${this.ns}:alerts`) ?? [];
  }

  saveAlerts(alerts: FleetAlert[]): void {
    this.write(`${this.ns}:alerts`, alerts.slice(0, 100));
  }

  async loadHistory(ref: string): Promise<CachedHistory | null> {
    const db = await this.db();
    if (!db) return null;
    return new Promise((resolve) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(`${this.ns}:${ref}`);
      req.onsuccess = () => resolve((req.result as CachedHistory | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  }

  async saveHistory(ref: string, readings: Reading[]): Promise<void> {
    const db = await this.db();
    if (!db) return;
    const value: CachedHistory = { readings: readings.slice(-MAX_CACHED_POINTS), savedAt: Date.now() };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, `${this.ns}:${ref}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  }

  async clear(): Promise<void> {
    try {
      this.storage.removeItem(`${this.ns}:fleet`);
      this.storage.removeItem(`${this.ns}:alerts`);
    } catch {
      /* ignore */
    }
    const db = await this.db();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  }

  // ------------------------------------------------------------------ internals

  private read<T>(key: string): T | null {
    try {
      const raw = this.storage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      /* quota exceeded / private mode: cache is best-effort */
    }
  }

  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private db(): Promise<IDBDatabase | null> {
    if (!this.idb) return Promise.resolve(null);
    if (!this.dbPromise) {
      const factory = this.idb;
      this.dbPromise = new Promise((resolve) => {
        try {
          const req = factory.open(DB_NAME, 1);
          req.onupgradeneeded = () => req.result.createObjectStore(STORE);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return this.dbPromise;
  }
}
