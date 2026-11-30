import type { AuthGateway, FleetApi } from '../application/ports';
import type { FleetAlert, Reading, Vehicle } from '../domain/types';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export class HttpFleetApi implements FleetApi {
  constructor(private readonly auth: AuthGateway & { refresh?: () => Promise<unknown> }) {}

  fleet(): Promise<Vehicle[]> {
    return this.request('/api/fleet');
  }

  history(ref: string, minutes: number): Promise<Reading[]> {
    return this.request(`/api/fleet/${encodeURIComponent(ref)}/history?minutes=${minutes}`);
  }

  alerts(): Promise<FleetAlert[]> {
    return this.request('/api/alerts?limit=100');
  }

  acknowledge(id: string): Promise<FleetAlert> {
    return this.request(`/api/alerts/${encodeURIComponent(id)}/ack`, { method: 'POST' });
  }

  private async request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const token = await this.auth.accessToken();
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (res.status === 401 && !retried && this.auth.refresh) {
      const next = await this.auth.refresh();
      if (next) return this.request<T>(path, init, true);
    }
    if (!res.ok) {
      let message = res.statusText;
      try {
        message = ((await res.json()) as { message?: string }).message ?? message;
      } catch {
        /* not json */
      }
      throw new ApiError(res.status, message);
    }
    return (await res.json()) as T;
  }
}
