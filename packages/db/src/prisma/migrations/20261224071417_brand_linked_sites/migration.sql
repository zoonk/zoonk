-- AlterTable
ALTER TABLE "brand_sites" ADD COLUMN     "linked_sites" TEXT[] DEFAULT ARRAY[]::TEXT[];
