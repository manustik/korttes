ALTER TABLE "sales" DROP CONSTRAINT "sales_invoice_number_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "sales_salon_invoice_idx" ON "sales" USING btree ("salon_id","invoice_number");