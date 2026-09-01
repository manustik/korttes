CREATE TABLE "discount_code_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discount_code_id" uuid NOT NULL,
	"salon_id" uuid NOT NULL,
	"auth_user_id" uuid NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "discount_code_redemptions" ADD CONSTRAINT "discount_code_redemptions_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_code_redemptions" ADD CONSTRAINT "discount_code_redemptions_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "discount_code_redemptions_code_user_unique" ON "discount_code_redemptions" USING btree ("discount_code_id","auth_user_id");--> statement-breakpoint
CREATE INDEX "discount_code_redemptions_salon_idx" ON "discount_code_redemptions" USING btree ("salon_id");--> statement-breakpoint
INSERT INTO "discount_code_redemptions" ("discount_code_id", "salon_id", "auth_user_id", "redeemed_at")
SELECT
	"salons"."discount_code_id",
	"salons"."id",
	"salons"."auth_user_id",
	COALESCE(MIN("payments"."paid_at"), MIN("payments"."created_at"), now())
FROM "salons"
INNER JOIN "payments" ON "payments"."salon_id" = "salons"."id"
WHERE
	"salons"."discount_code_id" IS NOT NULL
	AND "payments"."kind" = 'initial'
	AND "payments"."status" IN ('paid', 'partially_refunded', 'refunded')
GROUP BY "salons"."discount_code_id", "salons"."id", "salons"."auth_user_id"
ON CONFLICT ("discount_code_id", "auth_user_id") DO NOTHING;--> statement-breakpoint
ALTER TABLE "discount_code_redemptions" ENABLE ROW LEVEL SECURITY;
