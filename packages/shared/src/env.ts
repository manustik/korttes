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
    // Twilio SMS (optional: when unset, SMS sending is disabled and only logged).
    TWILIO_ACCOUNT_SID: z.string().min(1).optional(),
    TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
    // Alphanumeric sender ID (max 11 chars; must be CNMC-registered for Spain).
    SMS_SENDER_ID: z.string().min(1).max(11).default('KORTTE'),
    // Resend email (optional: when unset, emails are disabled and only logged).
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default('Kortte <onboarding@resend.dev>'),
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
    TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
    SMS_SENDER_ID: process.env.SMS_SENDER_ID,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY:
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY,
    VITE_APP_URL: process.env.VITE_APP_URL,
    VITE_API_URL: process.env.VITE_API_URL,
  },
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === 'true',
});
