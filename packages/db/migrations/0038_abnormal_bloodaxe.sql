ALTER TABLE "client_entitlements" DROP CONSTRAINT "client_entitlements_offer_id_client_offers_id_fk";
--> statement-breakpoint
ALTER TABLE "client_entitlements" ADD CONSTRAINT "client_entitlements_offer_id_client_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."client_offers"("id") ON DELETE cascade ON UPDATE no action;