/*
  Warnings:

  - The values [check_daily_insight] on the enum `FollowUpKind` will be removed. If these variants are still used in the database, this will fail.
  - The values [refused] on the enum `LiveCallEndReason` will be removed. If these variants are still used in the database, this will fail.
  - The values [clean,flagged] on the enum `StaffJobItemStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `notice_reread_source` on the `exam_blueprints` table. All the data in the column will be lost.
  - You are about to drop the column `end_unconfirmed` on the `live_call_connections` table. All the data in the column will be lost.
  - You are about to drop the column `dismissed_at` on the `mistake_patterns` table. All the data in the column will be lost.
  - You are about to drop the column `goal_id` on the `mistake_patterns` table. All the data in the column will be lost.
  - You are about to drop the column `practiced_at` on the `mistake_patterns` table. All the data in the column will be lost.
  - You are about to drop the column `source_version` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the column `kind` on the `staff_jobs` table. All the data in the column will be lost.
  - You are about to drop the column `reserved` on the `staff_jobs` table. All the data in the column will be lost.
  - You are about to drop the column `started_at` on the `study_sessions` table. All the data in the column will be lost.
  - You are about to drop the `clip_ending_audits` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `memory_insights` table. If the table is not empty, all the data it contains will be lost.

*/
-- Each table changes in its own transaction, so the migration never holds one table's lock while it
-- waits for another's, and the running release's writes that touch several tables can't deadlock it.
-- Each takes its table's lock before clearing it, so no row the running release writes meanwhile
-- slips past the clearing.

-- AlterEnum
BEGIN;
LOCK TABLE "follow_ups" IN ACCESS EXCLUSIVE MODE;
-- Today shows no tip from recent answers, so a check owed for one has nothing to run.
DELETE FROM "follow_ups" WHERE "kind" = 'check_daily_insight';
CREATE TYPE "FollowUpKind_new" AS ENUM ('place_exam_skills', 'refresh_path', 'prepare_goal', 'prepare_goal_lessons', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'draw_tutor_figure', 'remember_onboarding', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'grade_mock_essays', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'settle_mock', 'research_goal', 'repair_exam_graph_plans');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "live_call_connections" IN ACCESS EXCLUSIVE MODE;
-- A call its provider refuses now ends as failed.
UPDATE "live_call_connections" SET "end_reason" = 'failed' WHERE "end_reason" = 'refused';
CREATE TYPE "LiveCallEndReason_new" AS ENUM ('learner', 'deadline', 'reconnect', 'takeover', 'completion', 'failed');
ALTER TABLE "live_call_connections" ALTER COLUMN "end_reason" TYPE "LiveCallEndReason_new" USING ("end_reason"::text::"LiveCallEndReason_new");
ALTER TYPE "LiveCallEndReason" RENAME TO "LiveCallEndReason_old";
ALTER TYPE "LiveCallEndReason_new" RENAME TO "LiveCallEndReason";
DROP TYPE "public"."LiveCallEndReason_old";
ALTER TABLE "live_call_connections" DROP COLUMN "end_unconfirmed";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "staff_jobs", "staff_job_items" IN ACCESS EXCLUSIVE MODE;
-- Without its kind, a clip audit would read as a job that drafts lessons. Only its items end as
-- clean or flagged, and they go with it.
DELETE FROM "staff_jobs" WHERE "kind" = 'clip_audit';
CREATE TYPE "StaffJobItemStatus_new" AS ENUM ('queued', 'running', 'drafted', 'skipped', 'failed');
ALTER TABLE "public"."staff_job_items" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "staff_job_items" ALTER COLUMN "status" TYPE "StaffJobItemStatus_new" USING ("status"::text::"StaffJobItemStatus_new");
ALTER TYPE "StaffJobItemStatus" RENAME TO "StaffJobItemStatus_old";
ALTER TYPE "StaffJobItemStatus_new" RENAME TO "StaffJobItemStatus";
DROP TYPE "public"."StaffJobItemStatus_old";
ALTER TABLE "staff_job_items" ALTER COLUMN "status" SET DEFAULT 'queued';
ALTER TABLE "staff_jobs" DROP COLUMN "kind",
DROP COLUMN "reserved";
DROP TYPE "StaffJobKind";
COMMIT;

-- AlterTable
BEGIN;
LOCK TABLE "mistake_patterns" IN ACCESS EXCLUSIVE MODE;
-- v2.13.0 kept writing rules while v2.13.1 deployed: their questions had no id, so the rule stayed
-- hidden, and practicing or putting one away was recorded only in the columns dropped here. Do for
-- them what 20261222121654_ask_rule_questions_in_mistake_practice did, keeping an id already given.
UPDATE "mistake_patterns"
SET "content" = jsonb_set(
  "content" - 'examples',
  '{drill}',
  (
    SELECT COALESCE(
      jsonb_agg(
        question || jsonb_build_object(
          'id', COALESCE(question->>'id', gen_random_uuid()::text),
          'asked', COALESCE((question->>'asked')::boolean, false)
            OR "practiced_at" IS NOT NULL OR "dismissed_at" IS NOT NULL
        )
        ORDER BY position
      ),
      '[]'::jsonb
    )
    FROM jsonb_array_elements("content"->'drill') WITH ORDINALITY AS drill(question, position)
  )
)
WHERE jsonb_typeof("content"->'drill') = 'array';
ALTER TABLE "mistake_patterns" DROP COLUMN "dismissed_at",
DROP COLUMN "goal_id",
DROP COLUMN "practiced_at";
COMMIT;

-- AlterTable
BEGIN;
ALTER TABLE "exam_blueprints" DROP COLUMN "notice_reread_source";
COMMIT;

-- AlterTable
BEGIN;
ALTER TABLE "plans" DROP COLUMN "source_version";
COMMIT;

-- AlterTable
BEGIN;
ALTER TABLE "study_sessions" DROP COLUMN "started_at";
COMMIT;

-- Deleting an account locks `users`, then `goals`, then the insights of both. Each key drops only
-- once its parent table is locked, `users` first, so a deletion under way finishes before it.

-- DropForeignKey
BEGIN;
LOCK TABLE "users" IN ACCESS EXCLUSIVE MODE;
ALTER TABLE "memory_insights" DROP CONSTRAINT "memory_insights_user_id_fkey";
COMMIT;

-- DropForeignKey
BEGIN;
LOCK TABLE "goals" IN ACCESS EXCLUSIVE MODE;
ALTER TABLE "memory_insights" DROP CONSTRAINT "memory_insights_goal_id_fkey";
COMMIT;

-- DropTable
BEGIN;
DROP TABLE "memory_insights";
DROP TYPE "MemoryInsightKind";
DROP TYPE "MemoryInsightStatus";
COMMIT;

-- DropTable
BEGIN;
DROP TABLE "clip_ending_audits";
DROP TYPE "ClipEndingAddition";
DROP TYPE "ClipReading";
COMMIT;
