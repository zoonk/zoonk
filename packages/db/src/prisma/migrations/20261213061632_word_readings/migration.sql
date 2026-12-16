-- DropIndex
DROP INDEX "words_organization_id_target_language_word_key";

-- AlterTable
ALTER TABLE "lesson_words" ADD COLUMN     "pronunciation" TEXT,
ADD COLUMN     "pronunciation_tip" TEXT;

-- AlterTable
ALTER TABLE "words" ADD COLUMN     "meaning" TEXT,
ADD COLUMN     "reading_key" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "reading_language" VARCHAR(10);

-- CreateIndex
CREATE UNIQUE INDEX "words_organization_id_target_language_word_reading_key_key" ON "words"("organization_id", "target_language", "word", "reading_key");
