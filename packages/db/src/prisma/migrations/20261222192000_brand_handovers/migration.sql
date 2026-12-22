-- CreateTable
CREATE TABLE "brand_handovers" (
    "hidden_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "dispute_id" UUID,
    "claim_proof" "BrandClaimProof",
    "undone_at" TIMESTAMP(3),
    "swept_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_handovers_pkey" PRIMARY KEY ("hidden_id")
);

-- CreateTable
CREATE TABLE "brand_handover_people" (
    "hidden_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "brand_handover_people_pkey" PRIMARY KEY ("hidden_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brand_handovers_dispute_id_key" ON "brand_handovers"("dispute_id");

-- CreateIndex
CREATE INDEX "brand_handovers_organization_id_created_at_idx" ON "brand_handovers"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "brand_handovers_swept_at_created_at_idx" ON "brand_handovers"("swept_at", "created_at");

-- CreateIndex
CREATE INDEX "brand_handover_people_user_id_idx" ON "brand_handover_people"("user_id");

-- AddForeignKey
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_hidden_id_fkey" FOREIGN KEY ("hidden_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_hidden_id_fkey" FOREIGN KEY ("hidden_id") REFERENCES "brand_handovers"("hidden_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
