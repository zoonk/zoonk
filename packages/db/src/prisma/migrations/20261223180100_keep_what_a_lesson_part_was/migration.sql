-- AlterTable
ALTER TABLE "content_fixes" ADD COLUMN     "request_kept" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "origin_id" UUID;

-- AlterTable
ALTER TABLE "library_steps" ADD COLUMN     "origin_id" UUID;
