import { describe, expect, it, vi } from 'vitest';

// Native modules are irrelevant for this logic: stub them so the test runs in plain Node.
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('./config', () => ({ API_URL: 'http://test', WS_URL: 'ws://test' }));
vi.mock('expo-constants', () => ({ default: {} }));

import { ApiError } from './httpFleetApi';
import { AsyncPendingQueue } from './pendingQueue';

class MemStore {
  data = new Map<string, string>();
  async getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  async setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  async removeItem(k: string) {
    this.data.delete(k);
  }
}

const ack = (id: string) => ({ type: 'ack' as const, alertId: id, queuedAt: 1 });

describe('AsyncPendingQueue (offline sync)', () => {
  it('delivers queued actions in order and empties the queue', async () => {
    const q = new AsyncPendingQueue('admin', new MemStore() as never);
    await q.enqueue(ack('a'));
    await q.enqueue(ack('b'));
    const calls: string[] = [];
    const delivered = await q.flush({ acknowledge: async (id) => (calls.push(id), {} as never) });
    expect(delivered).toBe(2);
    expect(calls).toEqual(['a', 'b']);
    expect(await q.size()).toBe(0);
  });

  it('does not queue the same alert twice', async () => {
    const q = new AsyncPendingQueue('admin', new MemStore() as never);
    await q.enqueue(ack('a'));
    await q.enqueue(ack('a'));
    expect(await q.size()).toBe(1);
  });

  it('keeps everything queued (in order) while still offline', async () => {
    const q = new AsyncPendingQueue('admin', new MemStore() as never);
    await q.enqueue(ack('a'));
    await q.enqueue(ack('b'));
    const offline = { acknowledge: async () => Promise.reject(new TypeError('Network request failed')) };
    expect(await q.flush(offline as never)).toBe(0);
    expect(await q.size()).toBe(2);
  });

  it('drops actions the server definitively rejects but keeps going', async () => {
    const q = new AsyncPendingQueue('admin', new MemStore() as never);
    await q.enqueue(ack('gone'));
    await q.enqueue(ack('ok'));
    const api = {
      acknowledge: async (id: string) => {
        if (id === 'gone') throw new ApiError(404, 'alert not found');
        return {} as never;
      },
    };
    expect(await q.flush(api)).toBe(1);
    expect(await q.size()).toBe(0);
  });

  it('queues are isolated per user', async () => {
    const store = new MemStore();
    await new AsyncPendingQueue('admin', store as never).enqueue(ack('a'));
    expect(await new AsyncPendingQueue('operator', store as never).size()).toBe(0);
  });
});
