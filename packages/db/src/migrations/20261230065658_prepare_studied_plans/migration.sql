-- Preparing each plan someone studied in the past month is owed, and the daily sweep does it: their
-- next visit finds its short stages saved and the pictures of its next lessons drawn. A guest's
-- would come out of the day's budget all guests share.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'prepare_goal_lessons', "goals"."id"::text,
  jsonb_build_object('goalId', "goals"."id", 'lessonsAskedAt', NULL)
FROM "goals"
JOIN "plans" ON "plans"."goal_id" = "goals"."id"
JOIN "users" ON "users"."id" = "goals"."user_id"
WHERE "goals"."kind" <> 'explain'
  AND "goals"."status" = 'active'
  AND NOT "users"."is_anonymous"
  AND EXISTS (
    SELECT FROM "study_sessions"
    WHERE "study_sessions"."goal_id" = "goals"."id"
      AND "study_sessions"."created_at" > now() - interval '30 days'
  )
-- One already owed keeps the lessons it was asked for.
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
