CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_salon_id" uuid NOT NULL,
	"referred_salon_id" uuid NOT NULL,
	"rewarded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referrals_referred_salon_id_unique" UNIQUE("referred_salon_id")
);
--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "referral_code" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "referred_by_code" text;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_salon_id_salons_id_fk" FOREIGN KEY ("referrer_salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referred_salon_id_salons_id_fk" FOREIGN KEY ("referred_salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_referral_code_unique" UNIQUE("referral_code");
--> statement-breakpoint
ALTER TABLE "referrals" ENABLE ROW LEVEL SECURITY;
