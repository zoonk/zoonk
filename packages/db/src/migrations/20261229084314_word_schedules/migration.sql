ALTER TABLE "learner_words"
  ADD COLUMN "due_on" date,
  ADD COLUMN "recalled_on" date,
  ADD COLUMN "stage" smallint DEFAULT 0 NOT NULL;
-- A word reviewed in more than one meaning takes the schedule that got furthest. The rest of the
-- words learned so far keep no due day, so months of them never come back at once.
UPDATE "learner_words" AS word
SET "stage" = review."stage", "due_on" = review."due_on", "recalled_on" = review."last_reviewed_at"::date
FROM (
  SELECT DISTINCT ON ("user_id", "word_id") "user_id", "word_id", "stage", "due_on", "last_reviewed_at"
  FROM "word_meaning_reviews"
  ORDER BY "user_id", "word_id", "stage" DESC, "due_on" DESC
) AS review
WHERE word."user_id" = review."user_id" AND word."word_id" = review."word_id";
