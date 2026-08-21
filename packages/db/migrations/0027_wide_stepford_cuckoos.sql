ALTER TABLE "bookings" ALTER COLUMN "customer_lang" SET DEFAULT 'es';--> statement-breakpoint
ALTER TABLE "salons" ALTER COLUMN "max_no_shows" SET DEFAULT 3;--> statement-breakpoint
ALTER TABLE "salons" ALTER COLUMN "max_active_bookings" SET DEFAULT 3;--> statement-breakpoint
UPDATE "salons" SET "max_no_shows" = 3 WHERE "max_no_shows" IS NULL;--> statement-breakpoint
UPDATE "salons" SET "max_active_bookings" = 3 WHERE "max_active_bookings" IS NULL;--> statement-breakpoint
CREATE INDEX "bookings_customer_starts_idx" ON "bookings" USING btree ("customer_id","starts_at");
