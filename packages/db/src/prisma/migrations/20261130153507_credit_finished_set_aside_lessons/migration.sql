-- Finishing a lesson now completes its set-aside plan items too. Credit the ones learners already
-- finished, at their latest finish, so their Plan counts the lesson as studied.
UPDATE "plan_items" AS "item"
SET "status" = 'done', "completed_at" = "finish"."ended_at"
FROM (
  SELECT "item"."id", MAX("run"."ended_at") AS "ended_at"
  FROM "plan_items" AS "item"
  JOIN "plans" AS "plan" ON "plan"."id" = "item"."plan_id"
  JOIN "goals" AS "goal" ON "goal"."id" = "plan"."goal_id"
  JOIN "learning_events" AS "run"
    ON "run"."user_id" = "goal"."user_id"
    AND "run"."content_ids" @> jsonb_build_object('lessonId', "item"."lesson_id"::text)
  WHERE "item"."status" = 'skipped'
    AND "item"."kind" = 'lesson'
    AND "run"."kind" IN ('lesson', 'review')
    AND "run"."ended_at" IS NOT NULL
    AND ("run"."lesson_kind" IS NULL OR "run"."lesson_kind" <> 'capsule')
  GROUP BY "item"."id"
) AS "finish"
WHERE "item"."id" = "finish"."id" AND "item"."status" = 'skipped';
