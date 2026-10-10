import { getDb, type Salon, salons } from '@korttes/db';
import { hasProPlan } from '@korttes/shared';
import { env } from '@korttes/shared/env';
import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { getSupabaseAdmin } from '../lib/supabase.js';

export type AuthVariables = {
  authUserId: string;
  /** Verified email from Supabase Auth; used by the superadmin gate. */
  authEmail: string | null;
  /** null while the auth user has not completed onboarding yet. */
  salon: Salon | null;
};

/**
 * Validates the Authorization: Bearer <token> header against Supabase Auth.
 * Unlike a strict tenant guard, a missing salon row is allowed (the
 * onboarding flow runs authenticated but unprovisioned) — routes that need
 * a salon stack `requireSalon` on top.
 */
export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const header = c.req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    throw new HTTPException(401, { message: 'Missing Bearer token' });
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new HTTPException(401, { message: 'Empty Bearer token' });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new HTTPException(401, { message: 'Invalid token' });
  }

  const db = getDb();
  const salon = await db.query.salons.findFirst({
    where: eq(salons.authUserId, data.user.id),
  });

  c.set('authUserId', data.user.id);
  c.set('authEmail', data.user.email ?? null);
  c.set('salon', salon ?? null);

  await next();
});

export type SalonVariables = AuthVariables & { salon: Salon };

export const requireSalon = createMiddleware<{ Variables: SalonVariables }>(async (c, next) => {
  if (!c.get('salon')) {
    throw new HTTPException(403, { message: 'Salon not provisioned' });
  }
  await next();
});

/** The database paid-through date is authoritative alongside the provider status. */
export function hasActiveSalonSubscription(salon: Salon, now = new Date()): boolean {
  return hasProPlan(salon, now);
}

export const requireSalonAccess = createMiddleware<{ Variables: SalonVariables }>(
  async (c, next) => {
    if (c.get('salon').accessSuspended)
      throw new HTTPException(403, { message: 'salon_suspended' });
    await next();
  },
);

/**
 * Server-side payment guard. The web route guard is only UX; every paid API
 * capability must stack this middleware after `requireSalon`.
 */
export const requireActiveSubscription = createMiddleware<{ Variables: SalonVariables }>(
  async (c, next) => {
    if (!hasActiveSalonSubscription(c.get('salon'))) {
      throw new HTTPException(402, { message: 'pro_required' });
    }
    await next();
  },
);

/**
 * Gates the superadmin panel: the token's verified email must match
 * SUPERADMIN_EMAIL. Does NOT require a salon (the superadmin account has none).
 * Stack after requireAuth.
 */
export const requireSuperadmin = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const allowed = env.SUPERADMIN_EMAIL?.toLowerCase();
  const email = c.get('authEmail')?.toLowerCase();
  if (!allowed || !email || email !== allowed) {
    throw new HTTPException(403, { message: 'Forbidden' });
  }
  await next();
});
