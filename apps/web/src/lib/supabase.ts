import { createClient } from '@supabase/supabase-js';

/**
 * Plain browser client (localStorage persistence) — works unchanged inside
 * a Capacitor WebView, unlike @supabase/ssr.
 *
 * Auth options are explicit so session persistence is unmistakable: the session
 * is kept in localStorage and the token auto-refreshes. PKCE is the recommended
 * OAuth flow for SPAs/PWAs (handles the Google redirect code exchange safely).
 */
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  },
);
