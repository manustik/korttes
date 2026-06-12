import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

/**
 * Server env validator. ONLY the API imports this — the web app is a pure
 * browser SPA and reads `import.meta.env.VITE_*` directly (this module
 * references `process.env`, which does not exist in the browser bundle).
 * `.env` lives only at the repo root.
 */
export const env = createEnv({
  server: {
    DATABASE_URL: z.string().url(),
    SUPABASE_SECRET_KEY: z.string().min(1),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  },
  clientPrefix: 'VITE_',
  client: {
    VITE_SUPABASE_URL: z.string().url(),
    VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    VITE_APP_URL: z.string().url().default('http://localhost:5173'),
    VITE_API_URL: z.string().url().default('http://localhost:4000'),
  },
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
    NODE_ENV: process.env.NODE_ENV,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY:
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
    VITE_APP_URL: process.env.VITE_APP_URL,
    VITE_API_URL: process.env.VITE_API_URL,
  },
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === 'true',
});
