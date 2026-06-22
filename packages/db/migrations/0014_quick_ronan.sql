CREATE TABLE "salon_closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "salon_closures" ADD CONSTRAINT "salon_closures_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "salon_closures_salon_date_idx" ON "salon_closures" USING btree ("salon_id","date");
--> statement-breakpoint
ALTER TABLE "salon_closures" ENABLE ROW LEVEL SECURITY;
