-- A plan laid out on dates is read through the path it becomes, worked out again on every read of
-- Today and the learner summary. Saving that path is what a learner's next finished stop already
-- owes, so it's owed now for every active goal, and the daily sweep saves it.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "plans"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
WHERE "goals"."status" = 'active'
  AND ("plans"."inputs_key" IS NULL OR "plans"."inputs_key" NOT LIKE 'path:%')
ON CONFLICT ("user_id", "kind", "key") DO NOTHING;
