-- AlterTable
ALTER TABLE "brand_documents" ADD COLUMN     "pages_read" JSONB,
ADD COLUMN     "unread_pages" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
