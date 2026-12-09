-- The release still serving requests after drop_session_memory ran could keep writing session
-- facts and owing remember_session follow-ups, so repeat that cleanup before dropping the value.
-- The lock keeps a learner's edit, which makes a fact `said`, from landing between choosing the
-- facts and deleting them; reads go on.
BEGIN;
LOCK TABLE "memory_facts" IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE "session_memory_facts" AS
SELECT "id", "superseded_by_id" FROM "memory_facts"
WHERE "origin" = 'noticed' AND "category" = 'learning' AND "source_ref"->>'kind' = 'session';

-- Deleting a session fact would cascade to the fact it replaced. That fact follows the session
-- facts' replacements to the first one that stays: it's replaced by that one, or comes back when
-- the session fact was still current.
CREATE TEMP TABLE "kept_successors" AS
WITH RECURSIVE "hop" ("fact_id", "next_id") AS (
  SELECT "id", "superseded_by_id" FROM "memory_facts"
  WHERE "superseded_by_id" IN (SELECT "id" FROM "session_memory_facts")
    AND "id" NOT IN (SELECT "id" FROM "session_memory_facts")
  UNION ALL
  SELECT "hop"."fact_id", "session"."superseded_by_id"
  FROM "hop" JOIN "session_memory_facts" AS "session" ON "session"."id" = "hop"."next_id"
)
SELECT "fact_id", "next_id" FROM "hop"
WHERE "next_id" IS NULL OR "next_id" NOT IN (SELECT "id" FROM "session_memory_facts");

UPDATE "memory_facts"
SET
  "superseded_by_id" = "kept_successors"."next_id",
  "status" = CASE
    WHEN "kept_successors"."next_id" IS NULL AND "memory_facts"."status" = 'superseded'
      THEN 'active'::"MemoryFactStatus"
    ELSE "memory_facts"."status"
  END
FROM "kept_successors"
WHERE "memory_facts"."id" = "kept_successors"."fact_id";

DELETE FROM "memory_facts" WHERE "id" IN (SELECT "id" FROM "session_memory_facts");

DELETE FROM "follow_ups" WHERE "kind" = 'remember_session';

DROP TABLE "kept_successors";
DROP TABLE "session_memory_facts";

-- AlterEnum
CREATE TYPE "FollowUpKind_new" AS ENUM ('place_exam_skills', 'refresh_study_day', 'prepare_session', 'prepare_goal_lessons', 'prepare_goal_warm_up', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'prepare_level_test_out', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_session_plan', 'make_chapter_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'refresh_plan_suggestion', 'catch_up_mock_replan', 'research_goal', 'repair_exam_graph_plans');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";
COMMIT;
