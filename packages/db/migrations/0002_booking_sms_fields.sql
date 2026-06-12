ALTER TABLE "bookings" ADD COLUMN "customer_lang" text DEFAULT 'ca' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_sent_at" timestamp with time zone;