-- An owner-approved, one-time exception to never rewriting stored lessons: the planner and writer
-- now have the learner do the lesson's skill on a tool, after a bridge, with hints and a result
-- explained from their own work. Every public lesson planned before them is planned again, and
-- written again if it was written, the next time it's opened. Language lessons, challenge lessons
-- (their plan has no screens) and a learner's own private lessons keep theirs. A lesson a run is
-- planning or writing is left alone, so a learner waiting on it isn't interrupted, and a set-aside
-- lesson stays aside.
WITH "replanned" AS (
  SELECT "lesson"."id"
  FROM "library_lessons" AS "lesson"
  WHERE "lesson"."target_language" IS NULL
    AND "lesson"."visibility" = 'public'
    AND "lesson"."set_aside_at" IS NULL
    AND "lesson"."spec" ? 'screens'
    AND "lesson"."spec_status" = 'completed'
    AND "lesson"."content_status" <> 'running'
),
"retired" AS (
  UPDATE "library_steps"
  SET "retired_at" = CURRENT_TIMESTAMP
  WHERE "lesson_id" IN (SELECT "id" FROM "replanned") AND "retired_at" IS NULL
)
UPDATE "library_lessons"
SET
  "spec_status" = 'pending',
  "spec_run_id" = NULL,
  "content_status" = 'pending',
  "content_run_id" = NULL,
  "held_back_drafts" = '[]',
  "staged_summary" = NULL,
  "updated_at" = CURRENT_TIMESTAMP
WHERE "id" IN (SELECT "id" FROM "replanned");
