-- AlterTable
ALTER TABLE "pronunciation_reviews" ADD COLUMN     "sentence_id" UUID;

-- CreateIndex
CREATE INDEX "pronunciation_reviews_sentence_id_idx" ON "pronunciation_reviews"("sentence_id");

-- AddForeignKey
ALTER TABLE "pronunciation_reviews" ADD CONSTRAINT "pronunciation_reviews_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sentences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Each review takes a sentence to say that holds its word: the learner's latest wrong spoken answer
-- on one, else any spoken answer of theirs on one, else one from a lesson they answered in. A
-- sentence to say has two or more words, or two or more characters in an unspaced language. Reviews
-- with none wait for the word's next miss.
UPDATE "pronunciation_reviews" AS r
SET "sentence_id" = picked."sentence_id"
FROM (
  SELECT DISTINCT ON (r2."id") r2."id" AS "review_id", s."id" AS "sentence_id"
  FROM "pronunciation_reviews" AS r2
  JOIN "words" AS w ON w."id" = r2."word_id"
  JOIN "attempts" AS a ON a."user_id" = r2."user_id" AND a."step_id" IS NOT NULL
  JOIN "library_steps" AS answered ON answered."id" = a."step_id"
  JOIN "library_steps" AS st ON st."lesson_id" = answered."lesson_id" AND st."sentence_id" IS NOT NULL
  JOIN "sentences" AS s ON s."id" = st."sentence_id" AND s."target_language" = r2."language"
  WHERE r2."sentence_id" IS NULL
    AND EXISTS (
      SELECT 1
      FROM regexp_split_to_table(s."sentence", '\s+') AS token("text")
      WHERE lower(regexp_replace(token."text", '^[[:punct:]]+|[[:punct:]]+$', '', 'g')) = lower(w."word")
    )
    AND (
      (
        SELECT count(*)
        FROM regexp_split_to_table(s."sentence", '\s+') AS token("text")
        WHERE token."text" ~ '[[:alnum:]]'
      ) >= 2
      OR (
        split_part(r2."language", '-', 1) IN ('ja', 'yue', 'zh')
        AND char_length(regexp_replace(s."sentence", '[[:punct:][:space:]]', '', 'g')) >= 2
      )
    )
  ORDER BY
    r2."id",
    CASE
      WHEN st."id" = answered."id" AND st."kind" = 'spoken_answer' AND NOT a."is_correct" THEN 1
      WHEN st."id" = answered."id" AND st."kind" = 'spoken_answer' THEN 2
      ELSE 3
    END,
    a."answered_at" DESC,
    s."id"
) AS picked
WHERE r."id" = picked."review_id";
