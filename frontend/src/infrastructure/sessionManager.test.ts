import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backoffDelay } from './webSocketGateway';
import { InvalidCredentialsError, SessionManager } from './sessionManager';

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

const auth = (over: Partial<Record<string, unknown>> = {}) => ({
  accessToken: 'acc-1',
  refreshToken: 'ref-1',
  expiresInSeconds: 900,
  username: 'admin',
  displayName: 'Admin',
  role: 'ADMIN',
  ...over,
});

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('SessionManager', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('logs in and persists the session', async () => {
    fetchMock.mockReturnValueOnce(json(200, auth()));
    const storage = new FakeStorage();
    const sm = new SessionManager(storage);
    const s = await sm.login('admin', 'admin123');
    expect(s.role).toBe('ADMIN');
    expect(JSON.parse(storage.getItem('fleet.session.v1')!).accessToken).toBe('acc-1');
    // a new manager (page reload) restores it
    expect(new SessionManager(storage).current()?.username).toBe('admin');
  });

  it('maps 401 to InvalidCredentialsError', async () => {
    fetchMock.mockReturnValueOnce(json(401, { message: 'invalid credentials' }));
    await expect(new SessionManager(new FakeStorage()).login('a', 'b')).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('returns the current token while it is fresh and does not call the network', async () => {
    fetchMock.mockReturnValueOnce(json(200, auth()));
    const sm = new SessionManager(new FakeStorage());
    await sm.login('admin', 'x');
    fetchMock.mockClear();
    expect(await sm.accessToken()).toBe('acc-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes an expiring token once even with concurrent callers (single-flight)', async () => {
    fetchMock.mockReturnValueOnce(json(200, auth({ expiresInSeconds: 10 }))); // already inside the 30s margin
    const sm = new SessionManager(new FakeStorage());
    await sm.login('admin', 'x');
    fetchMock.mockReturnValueOnce(json(200, auth({ accessToken: 'acc-2', refreshToken: 'ref-2' })));
    const [a, b] = await Promise.all([sm.accessToken(), sm.accessToken()]);
    expect(a).toBe('acc-2');
    expect(b).toBe('acc-2');
    expect(fetchMock).toHaveBeenCalledTimes(2); // login + exactly one refresh
  });

  it('logs out when the refresh token is rejected', async () => {
    fetchMock.mockReturnValueOnce(json(200, auth({ expiresInSeconds: 10 })));
    const sm = new SessionManager(new FakeStorage());
    await sm.login('admin', 'x');
    fetchMock.mockReturnValueOnce(json(401, { message: 'token expired' }));
    await sm.accessToken();
    expect(sm.current()).toBeNull();
  });

  it('keeps the session when the refresh fails because the network is down (offline-first)', async () => {
    fetchMock.mockReturnValueOnce(json(200, auth({ expiresInSeconds: 10 })));
    const sm = new SessionManager(new FakeStorage());
    await sm.login('admin', 'x');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const token = await sm.accessToken();
    expect(token).toBe('acc-1');
    expect(sm.current()).not.toBeNull();
  });
});

describe('backoffDelay', () => {
  it('grows exponentially and caps at ~30s', () => {
    const mid = () => 0.5; // jitter factor = 1.0
    expect(backoffDelay(0, mid)).toBe(1000);
    expect(backoffDelay(1, mid)).toBe(2000);
    expect(backoffDelay(3, mid)).toBe(8000);
    expect(backoffDelay(10, mid)).toBe(30000);
  });
  it('applies +-20% jitter', () => {
    expect(backoffDelay(2, () => 0)).toBe(3200);
    expect(backoffDelay(2, () => 1)).toBe(4800);
  });
});
