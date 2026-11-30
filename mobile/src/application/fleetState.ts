import type { FleetAlert, Vehicle } from '../domain/types';

/** Pure state transitions for the live dashboard (easy to unit test, no React involved). */

export interface FleetState {
  vehicles: Record<string, Vehicle>;
  alerts: FleetAlert[];
  /** true while the data on screen comes from the offline cache and not from the server */
  fromCache: boolean;
  /** epoch ms of the last data that reflects the server (live frame, snapshot or cache timestamp) */
  lastSync: number | null;
}

export const MAX_ALERTS = 100;

export const initialFleetState: FleetState = { vehicles: {}, alerts: [], fromCache: false, lastSync: null };

export type FleetAction =
  | { type: 'hydrate'; vehicles: Vehicle[]; alerts: FleetAlert[]; savedAt: number | null }
  | { type: 'snapshot'; vehicles: Vehicle[]; alerts: FleetAlert[] | null; now: number }
  | { type: 'vehicle'; vehicle: Vehicle; now: number }
  | { type: 'alert'; alert: FleetAlert }
  | { type: 'acknowledged'; alert: FleetAlert }
  | { type: 'reset' };

const index = (list: Vehicle[]) => Object.fromEntries(list.map((v) => [v.ref, v]));

export function sortAlerts(alerts: FleetAlert[]): FleetAlert[] {
  return [...alerts]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_ALERTS);
}

export function fleetReducer(state: FleetState, action: FleetAction): FleetState {
  switch (action.type) {
    case 'hydrate':
      // Cache never overrides fresher data that is already on screen.
      if (state.lastSync !== null && !state.fromCache) return state;
      return {
        vehicles: index(action.vehicles),
        alerts: sortAlerts(action.alerts),
        fromCache: action.vehicles.length > 0,
        lastSync: action.savedAt,
      };
    case 'snapshot':
      return {
        vehicles: index(action.vehicles),
        alerts: action.alerts ? sortAlerts(action.alerts) : state.alerts,
        fromCache: false,
        lastSync: action.now,
      };
    case 'vehicle': {
      const prev = state.vehicles[action.vehicle.ref];
      // Ignore out-of-order frames.
      if (prev && prev.timestamp > action.vehicle.timestamp) return state;
      return {
        ...state,
        vehicles: { ...state.vehicles, [action.vehicle.ref]: action.vehicle },
        fromCache: false,
        lastSync: action.now,
      };
    }
    case 'alert': {
      if (state.alerts.some((a) => a.id === action.alert.id)) return state;
      return { ...state, alerts: sortAlerts([action.alert, ...state.alerts]) };
    }
    case 'acknowledged':
      return { ...state, alerts: state.alerts.map((a) => (a.id === action.alert.id ? action.alert : a)) };
    case 'reset':
      return initialFleetState;
  }
}

/** A vehicle that has not reported for this long is shown as stale. */
export const STALE_AFTER_MS = 30_000;

export function isStale(v: Vehicle, now: number): boolean {
  return now - Date.parse(v.timestamp) > STALE_AFTER_MS;
}
