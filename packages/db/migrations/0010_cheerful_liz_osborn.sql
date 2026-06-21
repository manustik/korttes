CREATE TABLE "salon_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "max_no_shows" integer;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "max_active_bookings" integer;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "allow_same_day" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "sanction_message" text;--> statement-breakpoint
ALTER TABLE "salon_blocks" ADD CONSTRAINT "salon_blocks_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_blocks" ADD CONSTRAINT "salon_blocks_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "salon_blocks_salon_customer_idx" ON "salon_blocks" USING btree ("salon_id","customer_id");
--> statement-breakpoint
ALTER TABLE "salon_blocks" ENABLE ROW LEVEL SECURITY;
