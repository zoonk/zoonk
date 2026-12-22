-- CreateEnum
CREATE TYPE "BrandClaimOutcome" AS ENUM ('granted', 'kept');

-- CreateTable
CREATE TABLE "brand_claim_disputes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "proof" "BrandClaimProof" NOT NULL,
    "outcome" "BrandClaimOutcome",
    "settled_at" TIMESTAMP(3),
    "settled_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_claim_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "brand_claim_disputes_organization_id_idx" ON "brand_claim_disputes"("organization_id");

-- CreateIndex
CREATE INDEX "brand_claim_disputes_user_id_idx" ON "brand_claim_disputes"("user_id");

-- CreateIndex
CREATE INDEX "brand_claim_disputes_settled_by_id_idx" ON "brand_claim_disputes"("settled_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_claim_disputes_open_key" ON "brand_claim_disputes"("organization_id", "user_id") WHERE (settled_at IS NULL);

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_settled_by_id_fkey" FOREIGN KEY ("settled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
