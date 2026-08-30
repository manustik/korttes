ALTER TABLE "service_combo_items" DROP CONSTRAINT "service_combo_items_component_service_id_services_id_fk";
--> statement-breakpoint
ALTER TABLE "service_combo_items" ADD CONSTRAINT "service_combo_items_component_service_id_services_id_fk" FOREIGN KEY ("component_service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;