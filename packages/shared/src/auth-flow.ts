import type { SalonPlan } from './plans';

export interface AuthSearch {
  next?: string;
  plan?: SalonPlan;
}

/** Navigation intent only; never use this to grant a role or paid entitlement. */
export function safeAuthNext(value: unknown): string | undefined {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    [...value].some((char) => char.charCodeAt(0) <= 32) ||
    /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|20)/i.test(value)
  )
    return undefined;
  return value;
}

export function authContext(next?: string): 'business' | 'customer' | 'worker' {
  const path = next?.split(/[?#]/)[0];
  if (path && /^\/trabajador(?:\/|$)/.test(path)) return 'worker';
  if (!path || /^\/(?:panel|activate|onboarding|superadmin)(?:\/|$)/.test(path)) return 'business';
  return 'customer';
}

export function parseAuthSearch(search: Record<string, unknown>): AuthSearch {
  const next = safeAuthNext(search.next);
  const plan =
    authContext(next) === 'business' && (search.plan === 'free' || search.plan === 'pro')
      ? search.plan
      : undefined;
  return { ...(next ? { next } : {}), ...(plan ? { plan } : {}) };
}

export function signupReturnUrl(
  origin: string,
  search: AuthSearch,
  path: '/login' | '/nueva-contrasena' = '/login',
): string {
  const url = new URL(path, origin);
  const safe = parseAuthSearch(search as Record<string, unknown>);
  if (safe.next) url.searchParams.set('next', safe.next);
  if (safe.plan) url.searchParams.set('plan', safe.plan);
  return url.toString();
}
