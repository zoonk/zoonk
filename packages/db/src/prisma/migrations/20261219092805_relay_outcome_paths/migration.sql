-- A learn plan's outcome skills, such as a career change's projects and job search, now keep the
-- place their graph gives them. Laying out each active plan with one again is owed, and the daily
-- sweep saves it.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "plans"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
WHERE "goals"."kind" = 'learn'
  AND "goals"."status" = 'active'
  AND "plans"."graph" @> '{"skills":[{"outcome":true}]}'
ON CONFLICT ("user_id", "kind", "key") DO UPDATE SET "failed_at" = NULL;
