-- The lessons-for-practice rewrite ran just before 20261221065417_rebuild_plans_without_their_opening
-- and set every written lesson back to pending, so that migration skipped the goals whose begun
-- lesson it rewrote. A lesson waiting to be written again still opens a plan, as it does once
-- saved: only a failed or set-aside lesson can't. That lesson becomes lesson 1, and laying the plan
-- out again is owed.
WITH "first_lessons" AS (
  SELECT DISTINCT ON ("goals"."id")
    "goals"."id" AS "goal_id",
    "study_session_blocks"."lesson_id",
    "study_session_blocks"."status",
    "study_session_blocks"."started_at"
  FROM "goals"
  JOIN "study_sessions" ON "study_sessions"."goal_id" = "goals"."id"
  JOIN "study_session_blocks" ON "study_session_blocks"."session_id" = "study_sessions"."id"
  WHERE "goals"."kind" IN ('learn', 'exam')
    AND "goals"."status" = 'active'
    AND "goals"."opening_lesson_id" IS NULL
    AND "study_session_blocks"."kind" = 'learn'
    AND "study_session_blocks"."lesson_id" IS NOT NULL
  ORDER BY "goals"."id", "study_session_blocks"."created_at", "study_session_blocks"."position"
),
"opened" AS (
  UPDATE "goals"
  SET "opening_lesson_id" = "first_lessons"."lesson_id",
    "opening_started_at" = "first_lessons"."started_at"
  FROM "first_lessons"
  WHERE "first_lessons"."goal_id" = "goals"."id"
    AND "first_lessons"."status" = 'active'
    AND "first_lessons"."started_at" IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM "plan_items"
      JOIN "plans" ON "plans"."id" = "plan_items"."plan_id"
      WHERE "plans"."goal_id" = "goals"."id"
        AND "plan_items"."lesson_id" = "first_lessons"."lesson_id"
        AND "plan_items"."status" = 'todo'
    )
    AND EXISTS (
      SELECT 1
      FROM "library_lessons"
      WHERE "library_lessons"."id" = "first_lessons"."lesson_id"
        AND "library_lessons"."content_status" <> 'failed'
        AND "library_lessons"."set_aside_at" IS NULL
    )
  RETURNING "goals"."id", "goals"."user_id"
)
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "opened"."user_id", 'refresh_path', "opened"."id"::text, jsonb_build_object('goalId', "opened"."id")
FROM "opened"
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
