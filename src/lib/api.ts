/**
 * API client for the mobile app.
 * - Access token: memory only.
 * - Refresh token: device keychain / keystore via expo-secure-store.
 * - 401 => one transparent refresh + retry.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { User } from './types';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const REFRESH_KEY = 'hotel.refreshToken';

let accessToken: string | null = null;
let memoryRefresh: string | null = null; // web preview fallback (SecureStore is native-only)
let refreshing: Promise<Session | null> | null = null;
let onSessionChange: ((user: User | null) => void) | null = null;

export interface Session {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export class ApiRequestError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const secure = {
  get: async () => (Platform.OS === 'web' ? memoryRefresh : SecureStore.getItemAsync(REFRESH_KEY)),
  set: async (v: string) => {
    if (Platform.OS === 'web') memoryRefresh = v;
    else await SecureStore.setItemAsync(REFRESH_KEY, v);
  },
  clear: async () => {
    if (Platform.OS === 'web') memoryRefresh = null;
    else await SecureStore.deleteItemAsync(REFRESH_KEY);
  },
};

export function setSessionListener(fn: (user: User | null) => void) {
  onSessionChange = fn;
}

async function rawRequest(path: string, init: RequestInit = {}, withAuth = true) {
  const headers: Record<string, string> = {
    'X-Client-App': 'mobile',
    Accept: 'application/json',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(withAuth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
  return fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) } });
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiRequestError(res.status, data?.error?.message ?? `Request failed (${res.status})`, data?.error?.code);
  }
  return data as T;
}

async function storeSession(s: Session) {
  accessToken = s.accessToken;
  await secure.set(s.refreshToken);
  onSessionChange?.(s.user);
}

export function refreshSession(): Promise<Session | null> {
  if (!refreshing) {
    refreshing = (async () => {
      const token = await secure.get();
      if (!token) return null;
      const res = await rawRequest('/api/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: token }) }, false);
      if (!res.ok) {
        // Only discard the stored token when the server rejected it.
        if (res.status === 401 || res.status === 403) {
          await secure.clear();
          accessToken = null;
          onSessionChange?.(null);
        }
        return null;
      }
      const session = (await res.json()) as Session;
      await storeSession(session);
      return session;
    })()
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await rawRequest(path, init);
  if (res.status === 401 && !path.startsWith('/api/auth/')) {
    if (await refreshSession()) res = await rawRequest(path, init);
  }
  return parse<T>(res);
}

export async function authenticate(path: '/api/auth/login' | '/api/auth/register', body: unknown) {
  const res = await rawRequest(path, { method: 'POST', body: JSON.stringify(body) }, false);
  const session = await parse<Session>(res);
  await storeSession(session);
  return session;
}

/** Change password (also the forced first-time change). Starts a fresh session. */
export async function changePassword(currentPassword: string, newPassword: string) {
  const res = await rawRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
  const session = await parse<Session>(res);
  await storeSession(session);
  return session;
}

export async function logout() {
  const token = await secure.get();
  try {
    if (token) await rawRequest('/api/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: token }) }, false);
  } catch {
    // ignore network errors on logout
  }
  await secure.clear();
  accessToken = null;
  onSessionChange?.(null);
}

let currency = 'NGN';

/** Set from the hotel's settings so every price shows in the hotel's currency. */
export function setCurrency(code: string) {
  if (/^[A-Z]{3}$/.test(code)) currency = code;
}

export function formatMoney(v: number, code = currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol', maximumFractionDigits: v % 1 === 0 ? 0 : 2 }).format(v);
  } catch {
    return `${code} ${v.toFixed(2)}`;
  }
}

export const post = (body: unknown = {}): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
