-- A plan made before separate subjects took turns still teaches one to its end before the next.
-- Laying each learn plan out again is owed, which keeps the stages its learner already reached.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "goals"
JOIN "plans" ON "plans"."goal_id" = "goals"."id"
WHERE "goals"."kind" = 'learn'
  AND "goals"."status" = 'active'
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
