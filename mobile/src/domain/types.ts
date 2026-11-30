export type Role = 'ADMIN' | 'USER' | 'DEVICE';

export interface Vehicle {
  ref: string;
  /** Already masked by the server for non-admins (DEV-****-XC54). */
  deviceId: string;
  name: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  fuelPercent: number;
  temperatureC: number;
  timestamp: string;
  /** Predictive data: only present for admins. */
  autonomyHours?: number;
  consumptionPctPerHour?: number;
  fuelAlert: boolean;
}

export interface Reading {
  timestamp: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  fuelPercent: number;
  temperatureC: number;
}

export type AlertType = 'FUEL_AUTONOMY_LOW' | 'TEMPERATURE_HIGH';
export type Severity = 'WARNING' | 'CRITICAL';

export interface FleetAlert {
  id: string;
  ref: string;
  deviceId: string;
  deviceName: string;
  type: AlertType;
  severity: Severity;
  message: string;
  value: number;
  createdAt: string;
  acknowledged: boolean;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** epoch ms when the access token expires */
  expiresAt: number;
  username: string;
  displayName: string;
  role: Role;
}

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

export type RealtimeEvent =
  | { type: 'vehicle'; data: Vehicle }
  | { type: 'alert'; data: FleetAlert }
  | { type: 'hello' }
  | { type: 'pong' };

export interface ChartPoint {
  t: number;
  speed: number;
  fuel: number;
  temp: number;
}
