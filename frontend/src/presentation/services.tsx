import { createContext, useContext, useSyncExternalStore } from 'react';
import type { FleetApi, RealtimeGateway } from '../application/ports';
import type { Session } from '../domain/types';
import type { SessionManager } from '../infrastructure/sessionManager';

/** Composition root output, injected through React context (keeps components free of `new`). */
export interface Services {
  auth: SessionManager;
  api: FleetApi;
  gateway: RealtimeGateway;
}

const ServicesContext = createContext<Services | null>(null);

export const ServicesProvider = ServicesContext.Provider;

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('ServicesProvider missing');
  return s;
}

export function useSession(): Session | null {
  const { auth } = useServices();
  return useSyncExternalStore(
    (cb) => auth.subscribe(cb),
    () => auth.current(),
  );
}
