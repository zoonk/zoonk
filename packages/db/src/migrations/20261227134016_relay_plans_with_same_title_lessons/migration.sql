-- A plan now drops a lesson for its title only when it shares a course or a skill with the other one.
-- Laying out each active exam and learn plan again is owed, so the lessons left out come back.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "goals"
JOIN "plans" ON "plans"."goal_id" = "goals"."id"
WHERE "goals"."kind" IN ('exam', 'learn')
  AND "goals"."status" = 'active'
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
