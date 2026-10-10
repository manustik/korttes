import { hasProPlan } from '@korttes/shared';
import { supabase } from './supabase';

const API_BASE = `${import.meta.env.VITE_API_URL ?? 'http://localhost:4000'}/api/v1`;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  const text = await res.text();
  if (!text) return res.statusText;
  try {
    const body = JSON.parse(text) as { message?: unknown; error?: unknown };
    if (typeof body.message === 'string') return body.message;
    if (typeof body.error === 'string') return body.error;
  } catch {
    // Hono HTTPException responses are plain text, so keep the original body.
  }
  return text;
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
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<T>;
}

/** Public endpoints — no auth. */
export function publicApi<T>(path: string, init?: RequestInit): Promise<T> {
  return request<T>(`/public${path}`, init);
}

/** Public endpoint that includes the required customer session token. */
export async function publicApiMaybeAuth<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession();
  return request<T>(`/public${path}`, init, data.session?.access_token);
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

/** Authenticated multipart upload. The browser sets the multipart boundary,
 * so we must not force a JSON Content-Type here. */
async function authedUpload<T>(base: string, path: string, file: File): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'No session');
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_BASE}${base}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readErrorMessage(res));
  }
  return res.json() as Promise<T>;
}

/** Salon admin multipart upload (e.g. logo or service image). */
export function adminUpload<T>(path: string, file: File): Promise<T> {
  return authedUpload<T>('/admin', path, file);
}

/** Worker profile multipart upload. */
export function workerUpload<T>(path: string, file: File): Promise<T> {
  return authedUpload<T>('/worker', path, file);
}

/** Subscription/billing endpoints — injects the Supabase session token. */
export function billingApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/billing', path, init);
}

/** Superadmin endpoints — injects the Supabase session token (403 if not allowed). */
export function superadminApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/superadmin', path, init);
}

/** Customer account endpoints (bookings, profile) — injects the session token. */
export function meApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/me', path, init);
}

/** Worker (barber) account endpoints — injects the session token. */
export function workerApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/worker', path, init);
}

/** Cross-role account lifecycle endpoints. */
export function accountApi<T>(path: string, init?: RequestInit): Promise<T> {
  return authedRequest<T>('/account', path, init);
}

/** Resolves to true only for the allowlisted superadmin account. */
export async function isSuperadmin(): Promise<boolean> {
  try {
    await superadminApi('/me');
    return true;
  } catch {
    return false;
  }
}

export interface MeResponse {
  salon: {
    id: string;
    subscriptionStatus: 'none' | 'active' | 'past_due' | 'canceled';
    currentPeriodEnd: string | null;
    accessSuspended?: boolean;
  } | null;
}

export interface AccountSummaryResponse {
  email: string | null;
  roles: {
    salon: boolean;
    customer: boolean;
    worker: boolean;
  };
  hasSubscription: boolean;
}

export function hasActiveSubscription(salon: NonNullable<MeResponse['salon']>): boolean {
  return hasProPlan(salon);
}

// Route guards run on every navigation AND on every link preload
// (defaultPreload: 'intent'). Without caching, hovering panel links floods
// /admin/me. Memoize the result briefly and dedupe in-flight calls.
let meCache: { at: number; data: MeResponse } | null = null;
let meInflight: Promise<MeResponse> | null = null;
let meGeneration = 0;
const ME_TTL_MS = 5000;

export async function getMe(): Promise<MeResponse> {
  if (meCache && Date.now() - meCache.at < ME_TTL_MS) return meCache.data;
  if (meInflight) return meInflight;
  const generation = meGeneration;
  meInflight = adminApi<MeResponse>('/me')
    .then((data) => {
      if (generation === meGeneration) {
        meCache = { at: Date.now(), data };
        meInflight = null;
      }
      return data;
    })
    .catch((err) => {
      if (generation === meGeneration) meInflight = null;
      throw err;
    });
  return meInflight;
}

/** Clear the cached /me (call on sign-in / sign-out). */
export function clearMeCache(): void {
  meGeneration++;
  meCache = null;
  meInflight = null;
}

/** Where a user should land right after authenticating. */
export async function destinationAfterAuth(
  preferredPlan?: 'free' | 'pro',
): Promise<
  '/superadmin' | '/panel' | '/activate' | '/trabajador' | '/mis-reservas' | '/onboarding'
> {
  // Resolve existing roles before treating an authenticated account as a new
  // salon. The account endpoint only reads profiles and never provisions one.
  if (await isSuperadmin()) return '/superadmin';
  if (preferredPlan) {
    const { salon } = await getMe();
    if (!salon) return '/onboarding';
    if (salon.accessSuspended || (preferredPlan === 'pro' && !hasActiveSubscription(salon)))
      return '/activate';
    return '/panel';
  }
  const account = await accountApi<AccountSummaryResponse>('');
  if (account.roles.salon) {
    const { salon } = await getMe();
    if (!salon) return '/onboarding';
    return '/panel';
  }
  if (account.roles.worker) return '/trabajador';
  if (account.roles.customer) return '/mis-reservas';
  return '/onboarding';
}
