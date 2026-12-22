-- CreateEnum
CREATE TYPE "BrandSiteState" AS ENUM ('reading', 'ready', 'unreadable', 'needsProof', 'refused');

-- AlterTable
ALTER TABLE "brand_sites" ADD COLUMN     "run_id" TEXT,
ADD COLUMN     "site_kind" TEXT,
ADD COLUMN     "state" "BrandSiteState" NOT NULL DEFAULT 'reading';

-- AlterTable
ALTER TABLE "brand_pages" RENAME COLUMN "activity" TO "explorer";

-- AlterTable
ALTER TABLE "brand_domains" ADD COLUMN     "checked_at" TIMESTAMP(3),
ADD COLUMN     "proved_at" TIMESTAMP(3),
ADD COLUMN     "remove_owed_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "brand_domains_proved_hostname_key" ON "brand_domains"("hostname") WHERE (proved_at IS NOT NULL);
