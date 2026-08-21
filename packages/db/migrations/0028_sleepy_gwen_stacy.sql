ALTER TABLE "bookings" ADD COLUMN "reminder_status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_next_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_last_error" text;--> statement-breakpoint
UPDATE "bookings"
SET "reminder_status" = CASE
	WHEN "reminder_sent_at" IS NOT NULL THEN 'sent'
	WHEN "status" <> 'confirmed' OR "starts_at" <= now() + interval '2 hours' THEN 'cancelled'
	ELSE 'pending'
END;--> statement-breakpoint
CREATE INDEX "bookings_reminder_due_idx" ON "bookings" USING btree ("reminder_status","starts_at","reminder_next_attempt_at");
