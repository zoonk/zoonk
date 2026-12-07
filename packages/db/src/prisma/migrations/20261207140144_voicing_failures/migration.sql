-- AlterTable
ALTER TABLE "sentences" ADD COLUMN     "audio_failures" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "words" ADD COLUMN     "audio_failures" INTEGER NOT NULL DEFAULT 0;
