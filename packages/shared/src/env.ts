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
    // Stripe Billing (primary production provider; optional when developing).
    STRIPE_SECRET_KEY: z.string().startsWith('sk_').optional(),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
    STRIPE_PRICE_ID: z.string().startsWith('price_').optional(),
    STRIPE_PRODUCT_ID: z.string().startsWith('prod_').optional(),
    STRIPE_PORTAL_CONFIGURATION_ID: z.string().startsWith('bpc_').optional(),
    // Mockup mode activates the subscription without contacting Stripe.
    BILLING_MOCK: z.enum(['true', 'false']).default('true'),
    /** Monthly subscription price in cents. */
    SUBSCRIPTION_PRICE_CENTS: z.coerce.number().int().positive().default(1699),
    // Superadmin panel: the single account allowed into /superadmin (no salon).
    SUPERADMIN_EMAIL: z.string().email().optional(),
    SUPERADMIN_PASSWORD: z.string().min(1).optional(),
    // Web Push (VAPID). Optional: when unset, push sending is disabled.
    VAPID_PUBLIC_KEY: z.string().min(1).optional(),
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z.string().min(1).default('mailto:contacto@korttes.com'),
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
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PRICE_ID: process.env.STRIPE_PRICE_ID,
    STRIPE_PRODUCT_ID: process.env.STRIPE_PRODUCT_ID,
    STRIPE_PORTAL_CONFIGURATION_ID: process.env.STRIPE_PORTAL_CONFIGURATION_ID,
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
