CREATE TABLE "stylist_hours" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stylist_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"opens_at" time NOT NULL,
	"closes_at" time NOT NULL,
	"break_starts_at" time,
	"break_ends_at" time
);
--> statement-breakpoint
ALTER TABLE "stylist_hours" ADD CONSTRAINT "stylist_hours_stylist_id_stylists_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stylist_hours_stylist_weekday_idx" ON "stylist_hours" USING btree ("stylist_id","weekday");
--> statement-breakpoint
ALTER TABLE "stylist_hours" ENABLE ROW LEVEL SECURITY;
