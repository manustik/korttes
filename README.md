<div align="center">
  <img src="apps/web/public/icon-192.png" width="96" height="96" alt="Korttes icon" />
  <h1>Korttes</h1>
  <p><strong>Open-source booking SaaS for hair salons and barbershops.</strong></p>
  <p>Give your salon a public booking page, a client portal, a team calendar, CRM, payments and a PWA — without per-booking commissions.</p>

  <p>
    <a href="https://korttes.com"><img alt="Live demo" src="https://img.shields.io/badge/demo-korttes.com-111?style=for-the-badge" /></a>
    <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue?style=for-the-badge" /></a>
    <a href="https://github.com/manustik/korttes/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/manustik/korttes/ci.yml?branch=main&style=for-the-badge" /></a>
    <a href="https://github.com/manustik/korttes/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/manustik/korttes?style=for-the-badge" /></a>
  </p>

  <p>
    <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
    <img alt="Hono" src="https://img.shields.io/badge/Hono-API-E36002?logo=hono&logoColor=white" />
    <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?logo=supabase&logoColor=white" />
    <img alt="Tailwind" src="https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white" />
    <img alt="Stripe" src="https://img.shields.io/badge/Stripe-Billing-635BFF?logo=stripe&logoColor=white" />
  </p>
</div>

![Korttes](apps/web/public/og.png)

## Why Korttes?

Salon software is often expensive, closed and full of per-booking fees. Korttes is a focused, open-source alternative:

- **Clients book in seconds.** A public page per salon with services, stylists, real availability and instant confirmation.
- **No account required.** Guests book with a unique manage link; optional Google sign-in for clients.
- **The salon runs the day.** Agenda, walk-ins, team, services, CRM, cash, inventory and statistics.
- **Grow revenue.** Promotions, discount codes, referrals, loyalty and a Pro subscription.
- **Install it like an app.** PWA with web push for clients and staff.

## Features

### Booking and client experience

- Public salon page with services, stylists, availability and prices
- Guest booking without an account
- Unique manage link to view, cancel or reschedule
- Optional client accounts with Google sign-in
- Calendar `.ics` download
- Waitlist and 10-minute slot holds
- Email confirmation and 24h reminders
- PWA and web push notifications

### Salon operations

- Day/month agenda with one column per stylist
- Walk-ins, manual bookings, blocks and time off
- Services, variants, extras, combos and pre-booking questions
- Team, permissions, stylist hours and closures
- Clients, notes, history and sanctions
- Cash sessions, sales, tips and invoice fields
- Inventory and product usage
- Loyalty programs and client offers
- Reviews and attendance protection

### Growth

- Discount codes, promotions and referrals
- CRM campaigns and delivery tracking
- Statistics: revenue, occupancy, peak hours, retention and staff performance
- Stripe subscriptions (Free + Pro) and customer portal
- Superadmin panel

### Platform

- Multi-tenant Postgres with Row Level Security on every table
- ES / CA
- Installable PWA
- Docker-ready, monorepo with Turborepo

## Live demo

**[korttes.com](https://korttes.com)**

The demo is a real deployment. Please don't create fake bookings in production.

## Tech stack

| Layer    | Tech                                                                   |
| -------- | ---------------------------------------------------------------------- |
| Web      | React 19, TanStack Router + Query, Vite 8, Tailwind CSS v4, TypeScript |
| API      | Hono, Zod, TypeScript                                                  |
| Data     | Supabase Postgres, Drizzle ORM, Supabase Auth                          |
| Payments | Stripe Billing                                                         |
| Email    | Resend                                                                 |
| Push     | Web Push (VAPID)                                                       |
| Monorepo | pnpm workspaces + Turborepo, Biome                                     |
| Tests    | Vitest                                                                 |

## Quick start

### 1. Prerequisites

- Node.js 22+
- pnpm 9+
- A Supabase project (free tier is fine)
- Optional: Stripe, Resend and VAPID keys for billing, email and push

### 2. Install

```bash
git clone https://github.com/manustik/korttes.git
cd korttes
pnpm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Fill at least:

```env
DATABASE_URL=postgresql://...:6543/postgres
DIRECT_DATABASE_URL=postgresql://...:5432/postgres
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

The canonical schema is validated in `packages/shared/src/env.ts`.

### 4. Create the database

```bash
pnpm db:migrate
```

### 5. Seed demo data (optional)

Set `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env` first, then:

```bash
pnpm db:seed
```

> The demo seed refuses to run when `NODE_ENV=production` unless `ALLOW_DEMO_SEED=true`. Never seed demo accounts in production.

### 6. Run

```bash
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:4000/api/v1

### 7. Checks

```bash
pnpm lint      # Biome lint + format check (read-only)
pnpm typecheck
pnpm test
pnpm build
```

`pnpm check` auto-fixes lint and formatting issues. `pnpm test:integration` runs the API integration suite against a local PostgreSQL test database (see [CONTRIBUTING.md](CONTRIBUTING.md#integration-tests)); CI runs all of these on every pull request.

## Architecture

```
apps/api        Hono API (/api/v1)
apps/web        React SPA (TanStack Router, PWA)
packages/db     Drizzle schema, migrations and seeds
packages/shared Zod schemas, env validation, availability logic
```

- The browser only talks to Supabase Auth; all business data goes through the API.
- RLS is enabled on every table with no policies, so the publishable key cannot read data directly.
- Double-booking is prevented by a Postgres exclusion constraint, not only by API checks.
- Stripe webhooks are the source of truth for subscription state.
- The API validates every payload with Zod.

## Documentation

- [Docs index](docs/README.md)
- [Notifications and push](docs/notifications.md)
- [Advanced features](docs/advanced-features.md)
- [Payments](docs/payments.md)
- [Backups](docs/backups.md)

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first.

Good first issues are labelled [`good first issue`](https://github.com/manustik/korttes/labels/good%20first%20issue).

## Security

Please do not open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

You can use Korttes commercially, modify it and distribute it, as long as you keep the copyright and attribution notices. If you build something with it, a link back is appreciated.

## Support the project

If Korttes saves you time or money, give it a star ⭐ and share it with a salon owner. Stars and forks are what help more small businesses find it.

<p align="center">
  <a href="https://github.com/manustik/korttes/stargazers">⭐ Star Korttes</a> ·
  <a href="https://github.com/manustik/korttes/fork">🍴 Fork it</a> ·
  <a href="https://github.com/manustik/korttes/issues">🐛 Report a bug</a>
</p>
