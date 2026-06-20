CREATE TYPE "public"."discount_kind" AS ENUM('percent', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."sms_kind" AS ENUM('confirmation', 'reminder', 'other');--> statement-breakpoint
CREATE TYPE "public"."sms_status" AS ENUM('sent', 'failed', 'disabled');--> statement-breakpoint
CREATE TABLE "discount_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kind" "discount_kind" NOT NULL,
	"value" integer NOT NULL,
	"duration_months" integer,
	"max_redemptions" integer,
	"times_redeemed" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discount_codes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sms_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"booking_id" uuid,
	"to" text NOT NULL,
	"kind" "sms_kind" DEFAULT 'other' NOT NULL,
	"status" "sms_status" NOT NULL,
	"segments" integer DEFAULT 1 NOT NULL,
	"provider" text DEFAULT 'afilnet' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "discount_code_id" uuid;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "discount_charges_remaining" integer;--> statement-breakpoint
ALTER TABLE "sms_messages" ADD CONSTRAINT "sms_messages_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_messages" ADD CONSTRAINT "sms_messages_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sms_messages_salon_idx" ON "sms_messages" USING btree ("salon_id");--> statement-breakpoint
CREATE INDEX "sms_messages_salon_created_idx" ON "sms_messages" USING btree ("salon_id","created_at");--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE set null ON UPDATE no action;