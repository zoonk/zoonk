-- CreateEnum
CREATE TYPE "BrandBillNoticeKind" AS ENUM ('limitNear', 'limitReached', 'usageJump', 'paymentFailed');

-- CreateTable
CREATE TABLE "brand_bill_notices" (
    "period_id" UUID NOT NULL,
    "kind" "BrandBillNoticeKind" NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_bill_notices_pkey" PRIMARY KEY ("period_id","kind")
);

-- CreateIndex
CREATE INDEX "brand_bill_notices_sent_at_idx" ON "brand_bill_notices"("sent_at");

-- AddForeignKey
ALTER TABLE "brand_bill_notices" ADD CONSTRAINT "brand_bill_notices_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
