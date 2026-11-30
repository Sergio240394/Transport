import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FleetApi, PendingAction, PendingQueue } from '../application/ports';
import { ApiError } from './httpFleetApi';

type Store = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Offline write queue (the "sync" half of offline support).
 * Acknowledging an alert while offline is applied optimistically in the UI and queued here;
 * `flush` replays it when connectivity returns. Rules:
 *  - network error  -> keep the action and stop (we are still offline)
 *  - server rejects (404 alert gone, 403 role changed...) -> drop it, replaying would never succeed
 */
export class AsyncPendingQueue implements PendingQueue {
  private flushing = false;
  private readonly key: string;

  constructor(username: string, private readonly store: Store = AsyncStorage) {
    this.key = `fleet.pending.v1:${username}`;
  }

  async enqueue(action: PendingAction) {
    const list = await this.load();
    if (action.type === 'ack' && list.some((a) => a.type === 'ack' && a.alertId === action.alertId)) return;
    await this.save([...list, action]);
  }

  async flush(api: Pick<FleetApi, 'acknowledge'>): Promise<number> {
    if (this.flushing) return 0;
    this.flushing = true;
    try {
      let delivered = 0;
      const remaining: PendingAction[] = [];
      const list = await this.load();
      for (let i = 0; i < list.length; i++) {
        const action = list[i];
        try {
          await api.acknowledge(action.alertId);
          delivered++;
        } catch (e) {
          if (e instanceof ApiError) continue; // permanent failure: discard
          remaining.push(action, ...list.slice(i + 1)); // offline: keep the rest, in order
          break;
        }
      }
      await this.save(remaining);
      return delivered;
    } finally {
      this.flushing = false;
    }
  }

  async size() {
    return (await this.load()).length;
  }

  async clear() {
    await this.store.removeItem(this.key);
  }

  private async load(): Promise<PendingAction[]> {
    try {
      const raw = await this.store.getItem(this.key);
      return raw ? (JSON.parse(raw) as PendingAction[]) : [];
    } catch {
      return [];
    }
  }

  private async save(list: PendingAction[]) {
    try {
      if (list.length) await this.store.setItem(this.key, JSON.stringify(list));
      else await this.store.removeItem(this.key);
    } catch {
      /* best effort */
    }
  }
}
