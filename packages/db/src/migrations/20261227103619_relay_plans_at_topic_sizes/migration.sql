-- A plan now holds about the lessons its skill graph gives each topic, and an exam's subjects take
-- turns by what they're worth. Laying out each active exam and learn plan again is owed, and the
-- daily sweep saves it. Lessons a learner finished or started stay.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "plans"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
WHERE "goals"."kind" IN ('exam', 'learn')
  AND "goals"."status" = 'active'
-- A run that already listed an older ask must not end this one.
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
