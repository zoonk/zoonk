-- A plan now opens on the lesson its learner was given at setup until they begin it, and on the
-- stage they started afterwards. Laying out each active plan again is owed, and the daily sweep
-- saves it.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "plans"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
WHERE "goals"."kind" <> 'explain'
  AND "goals"."status" = 'active'
-- A run that already listed an older ask must not end this one.
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
