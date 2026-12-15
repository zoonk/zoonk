-- AlterTable
ALTER TABLE "mock_exams" ADD COLUMN     "preparation_after" DOUBLE PRECISION,
ADD COLUMN     "preparation_before" DOUBLE PRECISION,
ADD COLUMN     "settled_reached" JSONB;
