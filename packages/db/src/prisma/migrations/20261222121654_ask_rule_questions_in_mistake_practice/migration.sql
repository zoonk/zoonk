-- DropForeignKey
ALTER TABLE "mistake_patterns" DROP CONSTRAINT "mistake_patterns_goal_id_fkey";

-- DropIndex
DROP INDEX "mistake_patterns_goal_id_idx";

-- Each question on a rule gets an id to be answered by; a drill already practiced or put away asks nothing again.
-- `examples` stays: the release still running reads it.
UPDATE "mistake_patterns"
SET "content" = jsonb_set(
  "content",
  '{drill}',
  (
    SELECT COALESCE(
      jsonb_agg(
        question || jsonb_build_object(
          'id', gen_random_uuid(),
          'asked', "practiced_at" IS NOT NULL OR "dismissed_at" IS NOT NULL
        )
        ORDER BY position
      ),
      '[]'::jsonb
    )
    FROM jsonb_array_elements("content"->'drill') WITH ORDINALITY AS drill(question, position)
  )
)
WHERE jsonb_typeof("content"->'drill') = 'array';

-- A finished drill was practice of mistakes on its own screen.
UPDATE "learning_events" SET "lesson_kind" = 'mistakePractice' WHERE "lesson_kind" = 'patternDrill';

-- Nothing opens a drill from a study block since the dated plan went.
UPDATE "study_session_blocks" SET "status" = 'skipped'
WHERE "status" = 'active' AND "payload"->>'patternId' IS NOT NULL;
