import type { AuthGateway, RealtimeGateway } from '../application/ports';
import type { ConnectionState, RealtimeEvent } from '../domain/types';
import { WS_URL } from './config';

/** Exponential backoff with jitter: 1s, 2s, 4s ... capped at 30s. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30_000, 1_000 * 2 ** attempt);
  return Math.round(base * (0.8 + random() * 0.4));
}

const HEARTBEAT_MS = 20_000;
const DEAD_AFTER_MS = 50_000;

/**
 * Resilient WebSocket client:
 *  - authenticates with the (refreshed) access token
 *  - reconnects forever with exponential backoff + jitter
 *  - heartbeat to detect half-open connections (laptop sleep, flaky mobile networks)
 *  - reacts to the browser online/offline events instead of waiting for timeouts
 */
export class WebSocketGateway implements RealtimeGateway {
  private socket: WebSocket | null = null;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private lastSeen = 0;
  private stopped = true;
  private onEvent: (e: RealtimeEvent) => void = () => undefined;
  private onState: (s: ConnectionState) => void = () => undefined;

  constructor(private readonly auth: AuthGateway) {}

  private readonly handleOnline = () => {
    clearTimeout(this.retryTimer);
    this.attempt = 0;
    void this.open();
  };

  private readonly handleOffline = () => {
    this.onState('offline');
    this.socket?.close();
  };

  connect(onEvent: (e: RealtimeEvent) => void, onState: (s: ConnectionState) => void): void {
    this.onEvent = onEvent;
    this.onState = onState;
    this.stopped = false;
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    void this.open();
  }

  disconnect(): void {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.heartbeat);
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    this.socket?.close();
    this.socket = null;
  }

  private opening = false;

  private async open(): Promise<void> {
    // `opening` prevents two concurrent open() calls (e.g. React StrictMode mount/unmount/mount) from
    // each creating a socket while the access token is being resolved.
    if (this.stopped || this.opening) return;
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    if (!navigator.onLine) {
      this.onState('offline');
      return;
    }
    this.onState(this.attempt === 0 ? 'connecting' : 'reconnecting');

    this.opening = true;
    let token: string | null;
    try {
      token = await this.auth.accessToken();
    } finally {
      this.opening = false;
    }
    if (!token || this.stopped) return;
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;

    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
    this.socket = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.lastSeen = Date.now();
      this.onState('live');
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        if (Date.now() - this.lastSeen > DEAD_AFTER_MS) ws.close();
        else if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, HEARTBEAT_MS);
    };

    ws.onmessage = (msg) => {
      this.lastSeen = Date.now();
      try {
        this.onEvent(JSON.parse(msg.data as string) as RealtimeEvent);
      } catch {
        /* ignore malformed frame */
      }
    };

    ws.onclose = () => {
      clearInterval(this.heartbeat);
      if (this.socket === ws) this.socket = null;
      if (this.stopped) return;
      this.onState(navigator.onLine ? 'reconnecting' : 'offline');
      this.retryTimer = setTimeout(() => void this.open(), backoffDelay(this.attempt++));
    };

    ws.onerror = () => ws.close();
  }
}
