-- CreateEnum
CREATE TYPE "BrandDocumentState" AS ENUM ('owed', 'reading', 'ready', 'failed');

-- CreateEnum
CREATE TYPE "BrandDocumentProblem" AS ENUM ('blocked', 'notFound', 'empty', 'unsupported', 'tooBig');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FollowUpKind" ADD VALUE 'read_brand_document';
ALTER TYPE "FollowUpKind" ADD VALUE 'write_brand_course';

-- AlterTable
ALTER TABLE "brand_documents" ADD COLUMN     "next_read_at" TIMESTAMP(3),
ADD COLUMN     "pages_found" INTEGER,
ADD COLUMN     "problem" "BrandDocumentProblem",
ADD COLUMN     "run_id" TEXT,
ADD COLUMN     "state" "BrandDocumentState" NOT NULL DEFAULT 'owed';

-- CreateIndex
CREATE INDEX "brand_documents_next_read_at_idx" ON "brand_documents"("next_read_at");
