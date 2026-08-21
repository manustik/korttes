CREATE TYPE "public"."waitlist_status" AS ENUM('active', 'notified', 'booked', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "waitlist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"preferred_stylist_id" uuid,
	"date" date NOT NULL,
	"customer_lang" text DEFAULT 'es' NOT NULL,
	"status" "waitlist_status" DEFAULT 'active' NOT NULL,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_preferred_stylist_id_stylists_id_fk" FOREIGN KEY ("preferred_stylist_id") REFERENCES "public"."stylists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "waitlist_salon_date_status_idx" ON "waitlist_entries" USING btree ("salon_id","date","status","created_at");--> statement-breakpoint
CREATE INDEX "waitlist_customer_status_idx" ON "waitlist_entries" USING btree ("customer_id","status","date");--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_active_unique_idx" ON "waitlist_entries" (
	"salon_id",
	"service_id",
	"customer_id",
	COALESCE("preferred_stylist_id", '00000000-0000-0000-0000-000000000000'::uuid),
	"date"
) WHERE "status" IN ('active', 'notified');--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_customer_lang_check"
	CHECK ("customer_lang" IN ('es', 'ca'));--> statement-breakpoint
ALTER TABLE "waitlist_entries" ENABLE ROW LEVEL SECURITY;
