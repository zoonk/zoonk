/*
  Warnings:

  - The values [settle_session_plan,prepare_level_test_out] on the enum `FollowUpKind` will be removed. If these variants are still used in the database, this will fail.
  - The values [plan_change] on the enum `MemoryInsightKind` will be removed. If these variants are still used in the database, this will fail.
  - The values [pending] on the enum `StudyBlockStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `user_count` on the `courses` table. All the data in the column will be lost.
  - You are about to drop the column `members_checked_at` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the column `start_snapshot` on the `study_sessions` table. All the data in the column will be lost.
  - You are about to drop the `anonymous_lesson_paces` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `essay_grade_claims` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `law_lookups` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `study_summary_visits` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `suggested_goals` table. If the table is not empty, all the data it contains will be lost.

*/
-- Each table changes in its own transaction, so the migration never holds one table's lock while it
-- waits for another's, and the running release's writes that touch several tables can't deadlock it.
-- Each takes its table's lock before clearing it, so no row the running release writes meanwhile
-- slips past the clearing and stops the type change.

-- AlterEnum
BEGIN;
LOCK TABLE "follow_ups" IN ACCESS EXCLUSIVE MODE;
-- Owed work the release before stopped running: a test-out writes its questions in the run its start
-- begins, and study sessions no longer ask placement questions.
DELETE FROM "follow_ups" WHERE "kind" IN ('prepare_level_test_out', 'settle_session_plan');
CREATE TYPE "FollowUpKind_new" AS ENUM ('place_exam_skills', 'refresh_path', 'prepare_goal_lessons', 'prepare_goal_warm_up', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'research_goal', 'repair_exam_graph_plans');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "memory_insights" IN ACCESS EXCLUSIVE MODE;
-- Insights no longer propose plan changes, so an offer an older release saved says nothing now, like
-- a check that found nothing.
UPDATE "memory_insights" SET "kind" = NULL, "message" = NULL, "payload" = '{}' WHERE "kind" = 'plan_change';
CREATE TYPE "MemoryInsightKind_new" AS ENUM ('tip');
ALTER TABLE "memory_insights" ALTER COLUMN "kind" TYPE "MemoryInsightKind_new" USING ("kind"::text::"MemoryInsightKind_new");
ALTER TYPE "MemoryInsightKind" RENAME TO "MemoryInsightKind_old";
ALTER TYPE "MemoryInsightKind_new" RENAME TO "MemoryInsightKind";
DROP TYPE "public"."MemoryInsightKind_old";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "study_session_blocks" IN ACCESS EXCLUSIVE MODE;
-- The plan no longer lays out blocks ahead of their start, so one still waiting was never started and
-- ends as skipped. New blocks start active.
-- The trigger that requires a completed block's day watches the column, so it's recreated around the
-- type change. It's dropped first, so the update below queues nothing for it.
DROP TRIGGER "study_session_blocks_finished_on_required" ON "study_session_blocks";
UPDATE "study_session_blocks" SET "status" = 'skipped' WHERE "status" = 'pending';
CREATE TYPE "StudyBlockStatus_new" AS ENUM ('active', 'completed', 'skipped');
ALTER TABLE "public"."study_session_blocks" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "study_session_blocks" ALTER COLUMN "status" TYPE "StudyBlockStatus_new" USING ("status"::text::"StudyBlockStatus_new");
ALTER TYPE "StudyBlockStatus" RENAME TO "StudyBlockStatus_old";
ALTER TYPE "StudyBlockStatus_new" RENAME TO "StudyBlockStatus";
DROP TYPE "public"."StudyBlockStatus_old";
ALTER TABLE "study_session_blocks" ALTER COLUMN "status" SET DEFAULT 'active';
CREATE CONSTRAINT TRIGGER "study_session_blocks_finished_on_required"
AFTER INSERT OR UPDATE OF "status", "finished_on" ON "study_session_blocks"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION require_block_finish_day();
COMMIT;

-- DropForeignKey
ALTER TABLE "anonymous_lesson_paces" DROP CONSTRAINT "anonymous_lesson_paces_lesson_id_fkey";

-- DropForeignKey
ALTER TABLE "essay_grade_claims" DROP CONSTRAINT "essay_grade_claims_user_id_fkey";

-- DropForeignKey
ALTER TABLE "study_summary_visits" DROP CONSTRAINT "study_summary_visits_user_id_fkey";

-- DropForeignKey
ALTER TABLE "suggested_goals" DROP CONSTRAINT "suggested_goals_user_id_fkey";

-- AlterTable
ALTER TABLE "courses" DROP COLUMN "user_count";

-- AlterTable
ALTER TABLE "plans" DROP COLUMN "members_checked_at";

-- AlterTable
ALTER TABLE "study_sessions" DROP COLUMN "start_snapshot";

-- DropTable
DROP TABLE "anonymous_lesson_paces";

-- DropTable
DROP TABLE "essay_grade_claims";

-- DropTable
DROP TABLE "law_lookups";

-- DropTable
DROP TABLE "study_summary_visits";

-- DropTable
DROP TABLE "suggested_goals";

-- DropEnum
DROP TYPE "SuggestedGoalStatus";
