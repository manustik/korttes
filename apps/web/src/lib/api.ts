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
