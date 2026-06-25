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
    // Resend email (optional: when unset, emails are disabled and only logged).
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default('Korttes <onboarding@resend.dev>'),
    // Redsys subscription billing (optional: unset → billing disabled).
    REDSYS_MERCHANT_CODE: z.string().min(1).optional(),
    REDSYS_TERMINAL: z.string().min(1).default('1'),
    REDSYS_SECRET_KEY: z.string().min(1).optional(),
    REDSYS_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
    // Mockup mode: "Pagar" activates the subscription directly instead of
    // going to Redsys. Set to 'false' (with real Redsys creds) to go live.
    BILLING_MOCK: z.enum(['true', 'false']).default('true'),
    /** Monthly subscription price in cents (founding price 9,99€ by default). */
    SUBSCRIPTION_PRICE_CENTS: z.coerce.number().int().positive().default(999),
    // Superadmin panel: the single account allowed into /superadmin (no salon).
    SUPERADMIN_EMAIL: z.string().email().optional(),
    SUPERADMIN_PASSWORD: z.string().min(1).optional(),
    // Web Push (VAPID). Optional: when unset, push sending is disabled.
    VAPID_PUBLIC_KEY: z.string().min(1).optional(),
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z.string().min(1).default('mailto:soporte@korttes.com'),
  },
  clientPrefix: 'VITE_',
  client: {
    VITE_SUPABASE_URL: z.string().url(),
    VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    VITE_APP_URL: z.string().url().default('http://localhost:5173'),
    VITE_API_URL: z.string().url().default('http://localhost:4000'),
    VITE_VAPID_PUBLIC_KEY: z.string().min(1).optional(),
  },
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
    NODE_ENV: process.env.NODE_ENV,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    REDSYS_MERCHANT_CODE: process.env.REDSYS_MERCHANT_CODE,
    REDSYS_TERMINAL: process.env.REDSYS_TERMINAL,
    REDSYS_SECRET_KEY: process.env.REDSYS_SECRET_KEY,
    REDSYS_ENV: process.env.REDSYS_ENV,
    BILLING_MOCK: process.env.BILLING_MOCK,
    SUBSCRIPTION_PRICE_CENTS: process.env.SUBSCRIPTION_PRICE_CENTS,
    SUPERADMIN_EMAIL: process.env.SUPERADMIN_EMAIL,
    SUPERADMIN_PASSWORD: process.env.SUPERADMIN_PASSWORD,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY:
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
    VITE_APP_URL: process.env.VITE_APP_URL,
    VITE_API_URL: process.env.VITE_API_URL,
    VITE_VAPID_PUBLIC_KEY: process.env.VITE_VAPID_PUBLIC_KEY,
  },
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === 'true',
});
