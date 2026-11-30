import type { AuthGateway } from '../application/ports';
import type { Role, Session } from '../domain/types';
import { API_URL } from './config';

const KEY = 'fleet.session.v1';
const REFRESH_MARGIN_MS = 30_000;

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  username: string;
  displayName: string;
  role: Role;
}

export class InvalidCredentialsError extends Error {}

/**
 * Owns the session lifecycle:
 *  login -> store {access(15m), refresh(7d)} -> refresh transparently shortly before expiry (single-flight)
 *  -> logout on a definitive 401 from /refresh.
 * A refresh that fails because the network is down does NOT log the user out: the app keeps working
 * from its offline cache and retries when connectivity returns.
 */
export class SessionManager implements AuthGateway {
  private session: Session | null = null;
  private listeners = new Set<(s: Session | null) => void>();
  private refreshing: Promise<Session | null> | null = null;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {
    try {
      const raw = this.storage.getItem(KEY);
      this.session = raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      this.session = null;
    }
  }

  current(): Session | null {
    return this.session;
  }

  subscribe(listener: (s: Session | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async login(username: string, password: string): Promise<Session> {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (res.status === 401) throw new InvalidCredentialsError('Invalid username or password');
    if (!res.ok) throw new Error(`Login failed (${res.status})`);
    const session = toSession((await res.json()) as AuthResponse);
    this.set(session);
    return session;
  }

  logout(): void {
    this.set(null);
  }

  async accessToken(): Promise<string | null> {
    const s = this.session;
    if (!s) return null;
    if (Date.now() < s.expiresAt - REFRESH_MARGIN_MS) return s.accessToken;
    const refreshed = await this.refresh();
    // Offline + expired: hand back the old token; the request will fail with a network error anyway.
    return refreshed?.accessToken ?? this.session?.accessToken ?? null;
  }

  refresh(): Promise<Session | null> {
    if (this.refreshing) return this.refreshing;
    const current = this.session;
    if (!current) return Promise.resolve(null);

    this.refreshing = (async () => {
      try {
        const res = await fetch(`${API_URL}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (res.status === 401 || res.status === 403) {
          this.set(null); // refresh token rejected: session is really over
          return null;
        }
        if (!res.ok) return null;
        const next = toSession((await res.json()) as AuthResponse);
        this.set(next);
        return next;
      } catch {
        return null; // network down: keep the session
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  private set(session: Session | null): void {
    this.session = session;
    try {
      if (session) this.storage.setItem(KEY, JSON.stringify(session));
      else this.storage.removeItem(KEY);
    } catch {
      /* storage unavailable (private mode): session lives in memory only */
    }
    this.listeners.forEach((l) => l(session));
  }
}

function toSession(r: AuthResponse): Session {
  return {
    accessToken: r.accessToken,
    refreshToken: r.refreshToken,
    expiresAt: Date.now() + r.expiresInSeconds * 1000,
    username: r.username,
    displayName: r.displayName,
    role: r.role,
  };
}
