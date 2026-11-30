import type { ConnectionState, FleetAlert, RealtimeEvent, Reading, Session, Vehicle } from '../domain/types';

/** Ports: the application layer depends on these interfaces, never on fetch/WebSocket/localStorage. */

export interface FleetApi {
  fleet(): Promise<Vehicle[]>;
  history(ref: string, minutes: number): Promise<Reading[]>;
  alerts(): Promise<FleetAlert[]>;
  acknowledge(id: string): Promise<FleetAlert>;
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

/** Offline cache, always scoped by the signed-in user. */
export interface OfflineCache {
  loadFleet(): CachedFleet | null;
  saveFleet(vehicles: Vehicle[]): void;
  loadAlerts(): FleetAlert[];
  saveAlerts(alerts: FleetAlert[]): void;
  loadHistory(ref: string): Promise<CachedHistory | null>;
  saveHistory(ref: string, readings: Reading[]): Promise<void>;
  clear(): Promise<void>;
}

export interface AuthGateway {
  current(): Session | null;
  subscribe(listener: (s: Session | null) => void): () => void;
  login(username: string, password: string): Promise<Session>;
  logout(): void;
  /** Returns a usable access token, refreshing it first when it is about to expire. */
  accessToken(): Promise<string | null>;
}
