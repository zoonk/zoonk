-- One transaction, so an interrupted run leaves nothing half done.
BEGIN;

-- The follow-ups workflow already ends calendar and study-day work as done without running it, so
-- the rows the previous release queued are deleted the same way.
DELETE FROM "follow_ups" WHERE "kind" IN ('refresh_study_day', 'prepare_session');

-- AlterEnum
-- Keeps the values in the order the database already sorts them by.
CREATE TYPE "FollowUpKind_new" AS ENUM ('prepare_goal_lessons', 'write_lesson', 'classify_mistake_cause', 'find_mistake_pattern', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'make_chapter_mind_map', 'prepare_placement_items', 'rebuild_goal_curriculum', 'settle_session_plan', 'voice_content_fix', 'write_sentence_orders', 'prepare_content_fix_media', 'suggest_profile_tools', 'prepare_mock_supply', 'update_lessons_showing', 'prepare_level_test_bank', 'prepare_level_test_out', 'replenish_level_test_checks', 'refresh_plan_suggestion', 'read_upload', 'answer_research_upload', 'write_second_take', 'catch_up_mock_replan', 'research_goal', 'repair_exam_graph_plans', 'prepare_goal_warm_up', 'check_speech_clip', 'place_exam_skills', 'judge_goal_audience', 'refresh_path');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";

-- Mocks and reviews were placed on days and aren't on the path, which deletes them the next time it's
-- saved; snapshots kept for undoing a change drop them too.
DELETE FROM "plan_items" WHERE "kind" IN ('mock', 'review');

UPDATE "plan_change_snapshots"
SET "plan" = jsonb_set(
  "plan",
  '{items}',
  COALESCE(
    (
      SELECT jsonb_agg("item" ORDER BY "place")
      FROM jsonb_array_elements("plan"->'items') WITH ORDINALITY AS "items" ("item", "place")
      WHERE "item"->>'kind' NOT IN ('mock', 'review')
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_path_exists("plan", '$.items[*] ? (@.kind == "mock" || @.kind == "review")');

-- AlterEnum
CREATE TYPE "PlanItemKind_new" AS ENUM ('lesson', 'chapter', 'checkpoint', 'boss');
ALTER TABLE "plan_items" ALTER COLUMN "kind" TYPE "PlanItemKind_new" USING ("kind"::text::"PlanItemKind_new");
ALTER TYPE "PlanItemKind" RENAME TO "PlanItemKind_old";
ALTER TYPE "PlanItemKind_new" RENAME TO "PlanItemKind";
DROP TYPE "public"."PlanItemKind_old";

-- Setup already skips the routine task, so it's removed as a finished task is.
UPDATE "plans" SET "setup_tasks" = array_remove("setup_tasks", 'routine')
WHERE 'routine' = ANY("setup_tasks");

-- AlterEnum
CREATE TYPE "PlanSetupTask_new" AS ENUM ('placement', 'notice');
ALTER TABLE "public"."plans" ALTER COLUMN "setup_tasks" DROP DEFAULT;
ALTER TABLE "plans" ALTER COLUMN "setup_tasks" TYPE "PlanSetupTask_new"[] USING ("setup_tasks"::text::"PlanSetupTask_new"[]);
ALTER TYPE "PlanSetupTask" RENAME TO "PlanSetupTask_old";
ALTER TYPE "PlanSetupTask_new" RENAME TO "PlanSetupTask";
DROP TYPE "public"."PlanSetupTask_old";
ALTER TABLE "plans" ALTER COLUMN "setup_tasks" SET DEFAULT ARRAY[]::"PlanSetupTask"[];

-- AlterTable
ALTER TABLE "goals" DROP COLUMN "daily_minutes",
DROP COLUMN "study_time";

-- AlterTable
ALTER TABLE "plan_items" DROP COLUMN "scheduled_for";

-- AlterTable
ALTER TABLE "plans" DROP COLUMN "covered_share",
DROP COLUMN "estimate_hours",
DROP COLUMN "summary";

-- AlterTable
ALTER TABLE "study_sessions" DROP COLUMN "end_snapshot",
DROP COLUMN "ended_at",
DROP COLUMN "fresh_start",
DROP COLUMN "full_meal_at",
DROP COLUMN "plan_version",
DROP COLUMN "planned_minutes",
DROP COLUMN "remedial_generation",
DROP COLUMN "status",
DROP COLUMN "stop_summary_visit_id",
DROP COLUMN "stopped_at",
DROP COLUMN "summary_stop_id";

-- DropEnum
DROP TYPE "StudyFreshStart";

-- DropEnum
DROP TYPE "StudySessionStatus";

-- A block completed while the previous release still ran keeps the day it was finished on, by the
-- rule lesson_path_sets_and_retired_plan_fields backfilled with and core saves (zone names match
-- in any case, as in the app); a set day stays.
UPDATE "study_session_blocks" AS "block"
SET "finished_on" =
  ("block"."completed_at" AT TIME ZONE 'UTC' AT TIME ZONE COALESCE("zone"."name", 'UTC'))::date
FROM "study_sessions" AS "session"
LEFT JOIN "goals" AS "goal" ON "goal"."id" = "session"."goal_id"
LEFT JOIN "pg_timezone_names" AS "zone" ON lower("zone"."name") = lower("goal"."timezone")
WHERE "session"."id" = "block"."session_id"
  AND "block"."status" = 'completed'
  AND "block"."completed_at" IS NOT NULL
  AND "block"."finished_on" IS NULL;

-- A completed block always has its day. The release still running saves the day in a second
-- statement of the finishing transaction, which a CHECK constraint would refuse, so this checks the
-- row as it stands at commit.
CREATE FUNCTION require_block_finish_day() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "study_session_blocks"
    WHERE "id" = NEW."id" AND "status" = 'completed' AND "finished_on" IS NULL
  ) THEN
    RAISE EXCEPTION 'study_session_blocks % is completed without finished_on', NEW."id"
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "study_session_blocks_finished_on_required"
AFTER INSERT OR UPDATE OF "status", "finished_on" ON "study_session_blocks"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION require_block_finish_day();

COMMIT;
