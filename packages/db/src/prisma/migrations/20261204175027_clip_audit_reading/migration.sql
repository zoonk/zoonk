-- CreateEnum
CREATE TYPE "ClipReading" AS ENUM ('right', 'otherWords', 'otherSounds');

-- AlterTable
ALTER TABLE "clip_ending_audits" ADD COLUMN     "reading" "ClipReading",
ADD COLUMN     "reading_heard" TEXT NOT NULL DEFAULT '';
