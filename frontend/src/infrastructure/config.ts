const origin = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8080';

export const API_URL = origin.replace(/\/$/, '');
export const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';
