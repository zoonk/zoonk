CREATE TABLE "brand_unpaid_invoices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"period_id" uuid NOT NULL,
	"since" timestamp(3) NOT NULL,
	"stripe_invoice_id" text,
	CONSTRAINT "brand_unpaid_invoices_period_id_stripe_invoice_id_key" UNIQUE NULLS NOT DISTINCT("period_id","stripe_invoice_id")
);
ALTER TABLE "brand_periods" DROP COLUMN "unpaid_since";
CREATE INDEX "brand_unpaid_invoices_stripe_invoice_id_idx" ON "brand_unpaid_invoices" ("stripe_invoice_id");
ALTER TABLE "brand_unpaid_invoices" ADD CONSTRAINT "brand_unpaid_invoices_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;