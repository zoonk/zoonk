-- One transaction, so an interrupted run leaves nothing half done.
BEGIN;

-- Plans change only when the learner asks, takes a test or their exam's official facts change, so
-- proposals the app made on its own (from the daily insight, skipped unit calls, the member check,
-- audience offers and product releases) are closed as no longer applying.
UPDATE "plan_changes"
SET "status" = 'replaced'
WHERE "status" = 'proposed'
  AND "payload"->>'source' IN ('memory', 'unitCallSkips', 'memberCheck', 'audience', 'release');

-- An accepted one stays in the plan's history, and undoing it no longer asks it again.
UPDATE "plan_changes"
SET "payload" = jsonb_set("payload", '{fromProposal}', 'false')
WHERE "status" = 'applied'
  AND "payload"->>'source' IN ('memory', 'unitCallSkips', 'memberCheck', 'audience', 'release')
  AND "payload"->>'fromProposal' = 'true';

-- A learner who turned down lessons for people in the field keeps that answer: the tutor read the
-- declined offer as their lean, and now reads their choice.
UPDATE "goals" AS "goal"
SET "audience_choice" = 'general'
FROM (
  SELECT DISTINCT ON ("plan"."goal_id") "plan"."goal_id", "change"."status", "change"."payload"
  FROM "plan_changes" AS "change"
  JOIN "plans" AS "plan" ON "plan"."id" = "change"."plan_id"
  WHERE "change"."payload"->>'source' = 'audience'
    AND "change"."status" IN ('proposed', 'declined')
  ORDER BY "plan"."goal_id", "change"."created_at" DESC, "change"."id" DESC
) AS "latest"
WHERE "goal"."id" = "latest"."goal_id"
  AND "latest"."status" = 'declined'
  AND "latest"."payload"->'operations' @> '[{"kind": "setAudience", "audience": "practitioner"}]'
  AND "goal"."audience_choice" IS NULL
  AND "goal"."audience" IS DISTINCT FROM 'practitioner';

-- The tutor no longer shows the app's audience offer under its answers.
UPDATE "lesson_questions"
SET "plan_change_id" = NULL
WHERE "plan_change_id" IN (
  SELECT "id" FROM "plan_changes" WHERE "payload"->>'source' = 'audience'
);

-- Owed work only those proposals needed: no release writes the follow-up kind, and a delayed
-- audience offer has nothing left to offer.
DELETE FROM "follow_ups" WHERE "kind" = 'refresh_plan_suggestion';
DELETE FROM "follow_ups" WHERE "kind" = 'judge_goal_audience' AND "input" ? 'offerAt';

-- AlterEnum
-- Keeps the values in the order the database already sorts them by.
CREATE TYPE "FollowUpKind_new" AS ENUM ('prepare_goal_lessons', 'write_lesson', 'classify_mistake_cause', 'find_mistake_pattern', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'make_chapter_mind_map', 'prepare_placement_items', 'rebuild_goal_curriculum', 'settle_session_plan', 'voice_content_fix', 'write_sentence_orders', 'prepare_content_fix_media', 'suggest_profile_tools', 'prepare_mock_supply', 'update_lessons_showing', 'prepare_level_test_bank', 'prepare_level_test_out', 'replenish_level_test_checks', 'read_upload', 'answer_research_upload', 'write_second_take', 'catch_up_mock_replan', 'research_goal', 'repair_exam_graph_plans', 'prepare_goal_warm_up', 'check_speech_clip', 'place_exam_skills', 'judge_goal_audience', 'refresh_path');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";

COMMIT;
