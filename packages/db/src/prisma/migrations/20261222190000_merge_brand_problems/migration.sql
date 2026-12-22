-- AlterEnum
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_problem';

-- AlterTable
ALTER TABLE "brand_problems" ADD COLUMN     "merged_into_id" UUID;

-- CreateIndex
CREATE INDEX "brand_problems_merged_into_id_idx" ON "brand_problems"("merged_into_id");

-- AddForeignKey
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;
