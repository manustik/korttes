-- A completed appointment still occupies its full scheduled interval. Keeping
-- completed rows in the exclusion predicate prevents a premature completion
-- from making the remaining minutes bookable under concurrent requests.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_no_overlap";
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (
    "stylist_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" <> 'cancelled' AND "status" <> 'no_show');
