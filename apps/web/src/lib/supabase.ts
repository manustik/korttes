import { createClient } from '@supabase/supabase-js';

/**
 * Plain browser client (localStorage persistence) — works unchanged inside
 * a Capacitor WebView, unlike @supabase/ssr.
 */
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
