-- AlterEnum
ALTER TYPE "BrandDocumentProblem" ADD VALUE 'pagesUnread';

-- AlterTable
ALTER TABLE "brand_documents" ADD COLUMN     "replacement_title" TEXT,
ADD COLUMN     "replacement_url" TEXT;
