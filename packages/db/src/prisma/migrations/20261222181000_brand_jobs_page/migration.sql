-- AlterTable
ALTER TABLE "brand_openings" ADD COLUMN     "edited_at" TIMESTAMP(3),
ADD COLUMN     "posting_url" TEXT;

-- AlterTable
ALTER TABLE "brand_sites" ADD COLUMN     "jobs_hash" TEXT,
ADD COLUMN     "jobs_read_at" TIMESTAMP(3),
ADD COLUMN     "jobs_url" TEXT;
