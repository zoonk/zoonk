DROP INDEX "study_session_blocks_mistakes_plan_id_mistakes_stage_key";
ALTER TABLE "study_sessions" ADD COLUMN "mistakes_claimed_at" timestamp(3);
-- A run is now known by the mistakes it holds, so one the old dated plan left open is closed: it was
-- on no screen, and would come back as the goal's mistakes under way.
UPDATE "study_session_blocks"
SET "status" = 'skipped'
WHERE "status" = 'active'
  AND "kind" = 'practice'
  AND "mistakes_stage" IS NULL
  AND "payload" -> 'mistakeIds' ->> 0 IS NOT NULL;
