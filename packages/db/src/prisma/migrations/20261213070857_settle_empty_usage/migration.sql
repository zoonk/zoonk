-- AlterTable
ALTER TABLE "usage_records" ADD COLUMN     "expires_at" TIMESTAMP(3),
ADD COLUMN     "released_at" TIMESTAMP(3),
ADD COLUMN     "tutor_revision" INTEGER;

-- CreateIndex
CREATE INDEX "usage_records_target_id_kind_idx" ON "usage_records"("target_id", "kind");
