import Constants from 'expo-constants';

/**
 * Backend URL resolution (first match wins):
 *  1. EXPO_PUBLIC_API_URL            (explicit, e.g. a deployed backend)
 *  2. app.json -> expo.extra.apiUrl
 *  3. the Metro dev-server host      (so a physical phone on the same Wi-Fi reaches your PC automatically)
 *  4. Android emulator loopback alias
 */
function resolve(): string {
  // Only accept real, non-empty strings (in SDK 58 the env value can arrive in other shapes).
  const candidates: unknown[] = [process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.extra?.apiUrl];
  const explicit = candidates.find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  if (explicit) return explicit.trim().replace(/\/$/, '');
  const hostUri: unknown = Constants.expoConfig?.hostUri;
  const host = typeof hostUri === 'string' ? hostUri.split(':')[0] : undefined;
  if (host) return `http://${host}:8080`;
  return 'http://10.0.2.2:8080';
}

export const API_URL = resolve();
export const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';
