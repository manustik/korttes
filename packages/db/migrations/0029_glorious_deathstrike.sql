CREATE TYPE "public"."cancellation_actor" AS ENUM('customer', 'salon', 'system');--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cancelled_by" "cancellation_actor";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "min_cancellation_hours" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "allow_customer_reschedule" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "min_cancellation_hours" integer;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "booking_advance_days" integer;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "max_customer_bookings_per_day" integer;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "notify_new_booking" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "notify_cancellation" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_min_cancellation_hours_check" CHECK ("min_cancellation_hours" BETWEEN 0 AND 168);--> statement-breakpoint
ALTER TABLE "stylists" ADD CONSTRAINT "stylists_min_cancellation_hours_check" CHECK ("min_cancellation_hours" IS NULL OR "min_cancellation_hours" BETWEEN 0 AND 168);--> statement-breakpoint
ALTER TABLE "stylists" ADD CONSTRAINT "stylists_booking_advance_days_check" CHECK ("booking_advance_days" IS NULL OR "booking_advance_days" BETWEEN 1 AND 365);--> statement-breakpoint
ALTER TABLE "stylists" ADD CONSTRAINT "stylists_customer_daily_limit_check" CHECK ("max_customer_bookings_per_day" IS NULL OR "max_customer_bookings_per_day" BETWEEN 1 AND 20);
