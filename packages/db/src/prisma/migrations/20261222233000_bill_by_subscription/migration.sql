-- DropIndex
DROP INDEX "brand_periods_closed_at_ends_at_idx";

-- DropIndex
DROP INDEX "brand_periods_organization_id_starts_at_key";

-- AlterTable
ALTER TABLE "brand_periods" ADD COLUMN     "billed_at" TIMESTAMP(3),
ADD COLUMN     "subscription_id" UUID;

-- A month belongs to the last plan saved before it was opened.
UPDATE "brand_periods" period
SET "subscription_id" = (
  SELECT plan."id" FROM "subscriptions" plan
  WHERE plan."reference_id" = period."organization_id" AND plan."provider" = 'stripe'
  ORDER BY (plan."id" < period."id") DESC, plan."id" DESC
  LIMIT 1
);

-- What an invoice already holds is never billed again.
UPDATE "brand_periods" SET "billed_at" = "closed_at" WHERE "stripe_invoice_id" IS NOT NULL;

-- AlterTable
ALTER TABLE "brand_periods" ALTER COLUMN "subscription_id" SET NOT NULL,
DROP COLUMN "ai_invoice_item_id",
DROP COLUMN "lesson_invoice_item_id",
DROP COLUMN "stripe_invoice_id";

-- AlterTable
ALTER TABLE "onboarding_drafts" ADD COLUMN     "brand_hold_id" UUID;

-- CreateIndex
CREATE INDEX "brand_periods_organization_id_starts_at_idx" ON "brand_periods"("organization_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "brand_periods_subscription_id_starts_at_key" ON "brand_periods"("subscription_id", "starts_at");

-- AddForeignKey
ALTER TABLE "brand_periods" ADD CONSTRAINT "brand_periods_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_brand_hold_id_fkey" FOREIGN KEY ("brand_hold_id") REFERENCES "brand_holds"("id") ON DELETE SET NULL ON UPDATE CASCADE;
