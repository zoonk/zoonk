-- Lessons completed now counts everything a learner finished, reviews, replays, practice and calls
-- included. The two completion counters already held those, one per finished activity.
UPDATE "daily_progress"
SET "lessons_completed" = "static_completed" + "interactive_completed"
WHERE "static_completed" + "interactive_completed" > "lessons_completed";

-- A finished mind map review counted in neither, so each adds one to its learner-local day.
UPDATE "daily_progress" AS "day"
SET "lessons_completed" = "day"."lessons_completed" + "review"."finished"
FROM (
  SELECT "user_id", "local_date", COUNT(*)::int AS "finished"
  FROM "learning_events"
  WHERE "lesson_kind" = 'mapReview' AND "ended_at" IS NOT NULL
  GROUP BY "user_id", "local_date"
) AS "review"
WHERE "day"."user_id" = "review"."user_id" AND "day"."date" = "review"."local_date";

-- The release still running during deployment adds only to the old counters. Keeping their sum equal
-- to lessons completed here lets the next schema change add exactly what that release wrote.
UPDATE "daily_progress"
SET "interactive_completed" = "lessons_completed" - "static_completed"
WHERE "static_completed" + "interactive_completed" < "lessons_completed";
