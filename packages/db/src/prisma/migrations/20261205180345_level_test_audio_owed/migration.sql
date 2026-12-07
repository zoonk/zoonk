-- AlterTable
ALTER TABLE "language_level_tests" ADD COLUMN     "audio_failures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "audio_owed_at" TIMESTAMP(3);

-- Every stored bank is checked once: one whose passages all have clips is cleared without voicing.
UPDATE "language_level_tests" SET "audio_owed_at" = NOW() WHERE "content" ? 'questions';
