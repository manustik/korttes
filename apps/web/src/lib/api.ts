import { supabase } from './supabase';

const API_BASE = `${import.meta.env.VITE_API_URL ?? 'http://localhost:4000'}/api/v1`;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = body.message ?? body.error ?? message;
    } catch {
      try {
        message = (await res.text()) || message;
      } catch {
        // keep statusText
      }
    }
    throw new ApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}

/** Public endpoints — no auth. */
export function publicApi<T>(path: string, init?: RequestInit): Promise<T> {
  return request<T>(`/public${path}`, init);
}

async function authedRequest<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'No session');
  return request<T>(`${base}${path}`, init, token);
}

/** Salon admin endpoints — injects the Supabase session token. */
export function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/admin', path, init);
}

/** End-client endpoints — injects the Supabase session token. */
export function customerApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/customer', path, init);
}

/** Subscription/billing endpoints — injects the Supabase session token. */
export function billingApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/billing', path, init);
}

export interface MeResponse {
  salon: { id: string } | null;
  isCustomer: boolean;
}

// Route guards run on every navigation AND on every link preload
// (defaultPreload: 'intent'). Without caching, hovering panel links floods
// /admin/me. Memoize the result briefly and dedupe in-flight calls.
let meCache: { at: number; data: MeResponse } | null = null;
let meInflight: Promise<MeResponse> | null = null;
const ME_TTL_MS = 5000;

export async function getMe(): Promise<MeResponse> {
  if (meCache && Date.now() - meCache.at < ME_TTL_MS) return meCache.data;
  if (meInflight) return meInflight;
  meInflight = adminApi<MeResponse>('/me')
    .then((data) => {
      meCache = { at: Date.now(), data };
      meInflight = null;
      return data;
    })
    .catch((err) => {
      meInflight = null;
      throw err;
    });
  return meInflight;
}

/** Clear the cached /me (call on sign-in / sign-out). */
export function clearMeCache(): void {
  meCache = null;
  meInflight = null;
}

// Distinguishes the two sign-up intents: a salon owner (goes through the
// 3-step salon onboarding) vs a client (no onboarding — straight to /my).
// Set during salon registration, cleared once the salon exists or on any
// client destination, so an ambiguous "no salon yet" user is never dropped
// into the salon onboarding by mistake.
const SALON_INTENT_KEY = 'korttes.salonSignup';

export function markSalonSignup(): void {
  try {
    localStorage.setItem(SALON_INTENT_KEY, '1');
  } catch {
    // ignore (private mode)
  }
}

export function clearSalonSignup(): void {
  try {
    localStorage.removeItem(SALON_INTENT_KEY);
  } catch {
    // ignore
  }
}

export function isSalonSignup(): boolean {
  try {
    return localStorage.getItem(SALON_INTENT_KEY) === '1';
  } catch {
    return false;
  }
}
