ALTER TABLE "library_lessons" ADD COLUMN "reading_signs" text[] DEFAULT '{}'::text[] NOT NULL;
-- A script's lesson written before signs were picked keeps the ones its cards teach.
UPDATE "library_lessons" AS lesson
SET "reading_signs" = card."signs"
FROM (
  SELECT "lesson_id", array_agg("content"->>'symbol' ORDER BY "position") AS "signs"
  FROM "library_steps"
  WHERE "kind" = 'alphabet' AND "retired_at" IS NULL AND NOT "staged" AND "content"->>'symbol' <> ''
  GROUP BY "lesson_id"
) AS card
WHERE card."lesson_id" = lesson."id" AND lesson."identity_key" ~ '^alphabet:.+:[0-9]+$';
