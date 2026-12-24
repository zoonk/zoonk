-- AlterEnum
ALTER TYPE "ContentPiece" ADD VALUE 'ownLesson';

SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "own_lessons" ADD COLUMN     "asked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

RESET ROLE;
