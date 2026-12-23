-- CreateEnum
CREATE TYPE "ContentStage" AS ENUM ('children', 'youngTeens');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "stage" "ContentStage";

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "stage" "ContentStage";

-- AlterTable
ALTER TABLE "library_lessons" ADD COLUMN     "stage" "ContentStage";
