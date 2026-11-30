import AsyncStorage from '@react-native-async-storage/async-storage';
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

/** Same lifecycle as the web client: login -> transparent single-flight refresh -> logout only on definitive 401. */
export class SessionManager implements AuthGateway {
  private session: Session | null = null;
  private listeners = new Set<(s: Session | null) => void>();
  private refreshing: Promise<Session | null> | null = null;

  async restore(): Promise<Session | null> {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      this.session = raw ? (JSON.parse(raw) as Session) : null;
    } catch {
      this.session = null;
    }
    return this.session;
  }

  current() {
    return this.session;
  }

  subscribe(listener: (s: Session | null) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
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
    await this.set(session);
    return session;
  }

  async logout(): Promise<void> {
    await this.set(null);
  }

  async accessToken(): Promise<string | null> {
    const s = this.session;
    if (!s) return null;
    if (Date.now() < s.expiresAt - REFRESH_MARGIN_MS) return s.accessToken;
    const refreshed = await this.refresh();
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
          await this.set(null);
          return null;
        }
        if (!res.ok) return null;
        const next = toSession((await res.json()) as AuthResponse);
        await this.set(next);
        return next;
      } catch {
        return null; // offline: keep the session
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  private async set(session: Session | null) {
    this.session = session;
    try {
      if (session) await AsyncStorage.setItem(KEY, JSON.stringify(session));
      else await AsyncStorage.removeItem(KEY);
    } catch {
      /* best effort */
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
