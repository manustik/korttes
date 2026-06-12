-- Hand-written migration. NEVER use `drizzle-kit push`: it does not know
-- about this constraint / RLS setup and would drop it. Migrations only.

-- Authoritative double-booking guard: two confirmed bookings for the same
-- stylist can never overlap in time. The API pre-checks for friendly 409s,
-- but this constraint is the source of truth under concurrency.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (
    "stylist_id" WITH =,
    tstzrange("starts_at", "ends_at") WITH &&
  ) WHERE ("status" = 'confirmed');
--> statement-breakpoint

-- Deny-all RLS: the browser only talks to Supabase Auth; all data access
-- goes through the API (Drizzle over DATABASE_URL, which bypasses RLS).
-- Enabling RLS with zero policies closes the PostgREST/publishable-key surface.
ALTER TABLE "salons" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "stylists" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "opening_hours" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
