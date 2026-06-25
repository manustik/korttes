import { type Customer, customers, getDb } from '@korttes/db';
import { eq } from 'drizzle-orm';
import { getSupabaseAdmin } from './supabase.js';

/** Verify a `Bearer <token>` header against Supabase Auth; null if absent/invalid. */
export async function authUserFromHeader(header?: string) {
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

interface CustomerProfile {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
}

/**
 * Find-or-create the customer row for an auth user, backfilling any profile
 * fields we've since learned (email from the token, name/phone from a booking).
 */
export async function ensureCustomer(
  authUserId: string,
  profile: CustomerProfile = {},
): Promise<Customer> {
  const db = getDb();
  const existing = await db.query.customers.findFirst({
    where: eq(customers.authUserId, authUserId),
  });

  if (existing) {
    const patch: Partial<CustomerProfile> = {};
    if (!existing.email && profile.email) patch.email = profile.email;
    if (!existing.name && profile.name) patch.name = profile.name;
    if (!existing.phone && profile.phone) patch.phone = profile.phone;
    if (Object.keys(patch).length === 0) return existing;
    const [updated] = await db
      .update(customers)
      .set(patch)
      .where(eq(customers.id, existing.id))
      .returning();
    return updated ?? existing;
  }

  const [created] = await db
    .insert(customers)
    .values({
      authUserId,
      email: profile.email ?? null,
      name: profile.name ?? null,
      phone: profile.phone ?? null,
      acceptedTermsAt: new Date(),
    })
    .returning();
  if (!created) throw new Error('Failed to create customer');
  return created;
}
