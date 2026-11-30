import type { ConnectionState, FleetAlert, RealtimeEvent, Reading, Session, Vehicle } from '../domain/types';

/** Ports (same contracts as the web app, but storage is async on React Native). */

export interface FleetApi {
  fleet(): Promise<Vehicle[]>;
  history(ref: string, minutes: number): Promise<Reading[]>;
  alerts(): Promise<FleetAlert[]>;
  acknowledge(id: string): Promise<FleetAlert>;
  registerPushToken(token: string): Promise<void>;
}

export interface RealtimeGateway {
  connect(onEvent: (e: RealtimeEvent) => void, onState: (s: ConnectionState) => void): void;
  disconnect(): void;
}

export interface CachedFleet {
  vehicles: Vehicle[];
  savedAt: number;
}

export interface CachedHistory {
  readings: Reading[];
  savedAt: number;
}

export interface OfflineCache {
  loadFleet(): Promise<CachedFleet | null>;
  saveFleet(vehicles: Vehicle[]): Promise<void>;
  loadAlerts(): Promise<FleetAlert[]>;
  saveAlerts(alerts: FleetAlert[]): Promise<void>;
  loadHistory(ref: string): Promise<CachedHistory | null>;
  saveHistory(ref: string, readings: Reading[]): Promise<void>;
  clear(): Promise<void>;
}

/** Actions performed while offline, replayed when the connection returns. */
export interface PendingAction {
  type: 'ack';
  alertId: string;
  queuedAt: number;
}

export interface PendingQueue {
  enqueue(action: PendingAction): Promise<void>;
  /** Replays queued actions; returns how many were delivered. Actions that fail with a network error stay queued. */
  flush(api: Pick<FleetApi, 'acknowledge'>): Promise<number>;
  size(): Promise<number>;
  clear(): Promise<void>;
}

export interface AuthGateway {
  restore(): Promise<Session | null>;
  current(): Session | null;
  subscribe(listener: (s: Session | null) => void): () => void;
  login(username: string, password: string): Promise<Session>;
  logout(): Promise<void>;
  accessToken(): Promise<string | null>;
}
