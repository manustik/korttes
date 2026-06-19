import { env } from '@korttes/shared/env';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/**
 * Server-side Supabase client using the secret key (`sb_secret_*`).
 * Used only to validate incoming Bearer tokens against Supabase Auth —
 * all data access goes through Drizzle/DATABASE_URL.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  client = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
