import NetInfo, { NetInfoSubscription } from '@react-native-community/netinfo';
import type { AuthGateway, RealtimeGateway } from '../application/ports';
import type { ConnectionState, RealtimeEvent } from '../domain/types';
import { WS_URL } from './config';

export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30_000, 1_000 * 2 ** attempt);
  return Math.round(base * (0.8 + random() * 0.4));
}

const HEARTBEAT_MS = 20_000;
const DEAD_AFTER_MS = 50_000;

/** Resilient WebSocket for RN: token auth, backoff reconnect, heartbeat and NetInfo-driven reconnection. */
export class WsGateway implements RealtimeGateway {
  private socket: WebSocket | null = null;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private lastSeen = 0;
  private stopped = true;
  private online = true;
  private unsubscribe: NetInfoSubscription | undefined;
  private onEvent: (e: RealtimeEvent) => void = () => undefined;
  private onState: (s: ConnectionState) => void = () => undefined;

  constructor(private readonly auth: AuthGateway) {}

  connect(onEvent: (e: RealtimeEvent) => void, onState: (s: ConnectionState) => void): void {
    this.onEvent = onEvent;
    this.onState = onState;
    this.stopped = false;
    this.unsubscribe = NetInfo.addEventListener((s) => {
      const nowOnline = !!s.isConnected && s.isInternetReachable !== false;
      const wasOnline = this.online;
      this.online = nowOnline;
      if (!nowOnline) {
        this.onState('offline');
        this.socket?.close();
      } else if (!wasOnline) {
        clearTimeout(this.retryTimer);
        this.attempt = 0;
        void this.open();
      }
    });
    void this.open();
  }

  disconnect(): void {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.heartbeat);
    this.unsubscribe?.();
    this.socket?.close();
    this.socket = null;
  }

  private opening = false;

  private async open(): Promise<void> {
    if (this.stopped || this.opening) return;
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    if (!this.online) {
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
        this.onEvent(JSON.parse(String(msg.data)) as RealtimeEvent);
      } catch {
        /* ignore */
      }
    };
    ws.onclose = () => {
      clearInterval(this.heartbeat);
      if (this.socket === ws) this.socket = null;
      if (this.stopped) return;
      this.onState(this.online ? 'reconnecting' : 'offline');
      this.retryTimer = setTimeout(() => void this.open(), backoffDelay(this.attempt++));
    };
    ws.onerror = () => ws.close();
  }
}
