-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_page';
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_document';
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_opening';

-- AlterTable
ALTER TABLE "brand_documents" ADD COLUMN     "archived_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "archived_at" TIMESTAMP(3);
