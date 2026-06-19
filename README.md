# korttes

Mobile-first booking SaaS for hair salons. Salons register, set up opening
hours, stylists and services, and share a public link where clients book
without an account. Clients get a unique link to view or cancel their booking.

## Stack

- **Web**: Vite + React 19 + TanStack Router (pure SPA, Capacitor-ready) + TanStack Query + Tailwind v4
- **API**: Hono + @hono/node-server (`/api/v1`)
- **DB**: Supabase Postgres via Drizzle ORM (auth via Supabase Auth)
- **Monorepo**: pnpm workspaces + Turborepo, Biome for lint/format

```
apps/api        Hono API (port 4000)
apps/web        SPA (port 5173)
packages/db     Drizzle schema, migrations, seed
packages/shared Zod schemas, env, availability algorithm
```

## Setup

1. `pnpm install`
2. Create a Supabase project and copy `.env.example` to `.env`:
   - `DATABASE_URL` → **transaction pooler** url (port **6543**)
   - `DIRECT_DATABASE_URL` → **session pooler** url (port **5432**, used by drizzle-kit)
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
3. `pnpm db:migrate`
4. `pnpm db:seed` → demo salon at `/demo`, login `demo@korttes.local` / `REDACTED_DEMO_PASSWORD`
5. `pnpm dev` → web on :5173, api on :4000

## Client accounts (optional)

Guests book without an account. After booking, the manage page offers
"Continue with Google" (Supabase OAuth); a logged-in client auto-claims the
booking via its cancelToken (possession = ownership) and sees everything at
`/my`. Salon owners and clients are told apart by row existence (`salons` vs
`customers` keyed by `auth_user_id`) — `GET /admin/me` returns `isCustomer`
so the router sends each role to its home.

To enable Google sign-in: create an OAuth client in Google Cloud Console
(redirect URI `https://<project>.supabase.co/auth/v1/callback`), then paste
the client ID/secret in Supabase → Authentication → Providers → Google, and
add the app origin under Authentication → URL Configuration → Redirect URLs
(e.g. `http://localhost:5174/**`).

## Subscriptions (Redsys)

Salons pay a monthly subscription via **Redsys** (Stripe is unavailable in
Andorra), billed through the nodecodex Andorran company. Without
`REDSYS_MERCHANT_CODE`/`REDSYS_SECRET_KEY` billing is disabled (endpoints
return 503); `.env.example` ships the public Redsys **sandbox** credentials.

- First payment runs on the Redsys hosted page with **COF tokenization**; the
  card token is stored on success (server-to-server notification at
  `POST /api/v1/redsys/notification`, signature-verified).
- Monthly recurring charges are merchant-initiated with the stored token by an
  in-process loop (`apps/api/src/lib/billing.ts`), claimed atomically to avoid
  double charges.
- Code: `apps/api/src/lib/redsys.ts`, `lib/billing.ts`, `routes/billing.ts`.
  Subscription state lives on `salons`; charge history in `payments`.
- See [docs/payments.md](./docs/payments.md) for the full flow and go-live steps.

## Database rules

- **Never run `drizzle-kit push`** — the no-overlap exclusion constraint and
  the RLS statements live in hand-written migrations and `push` would drop
  them. Use `pnpm db:generate` + `pnpm db:migrate` only.
- Double-booking protection is the Postgres exclusion constraint
  `bookings_no_overlap` (`stylist_id`, `tstzrange(starts_at, ends_at)` on
  `status = 'confirmed'`); the API pre-checks only for friendly 409s.
- RLS is enabled with **no policies** on every table: the browser only talks
  to Supabase Auth, all data goes through the API (Drizzle over
  `DATABASE_URL`).

## Notifications

Confirmation + 24h reminder are sent **by email via Resend** (customer email
is required in the booking wizard). Without `RESEND_API_KEY` the messages are
logged to the console instead of sent. Language follows the customer's CA/ES
choice in the wizard (`bookings.customer_lang`).

- Reminder ~24h before the appointment, sent by an in-process loop in the API
  (every 10 min; `bookings.reminder_sent_at` is claimed atomically so
  concurrent instances never double-send). Last-minute bookings (<2h old)
  skip the reminder.
- An SMS channel (Twilio, alphanumeric sender ID) exists in
  `apps/api/src/lib/sms.ts` as a future premium option — currently unused.
  If enabled some day: Andorra needs no sender registration; **Spain requires
  the alias to be registered with the CNMC** since 2026-06-07.

## Scripts

```
pnpm dev          # api + web
pnpm build        # build everything
pnpm typecheck    # tsc across packages
pnpm test         # vitest (shared availability/time)
pnpm check        # biome lint + format
pnpm db:generate  # generate migrations from schema
pnpm db:migrate   # apply migrations
pnpm db:seed      # idempotent demo data
```
