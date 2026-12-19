/*
  Warnings:

  - The values [warm_up] on the enum `ContentFixUnit` will be removed. If these variants are still used in the database, this will fail.
  - The values [step_variant] on the enum `FeedbackContentKind` will be removed. If these variants are still used in the database, this will fail.
  - The values [prepare_goal_warm_up] on the enum `FollowUpKind` will be removed. If these variants are still used in the database, this will fail.
  - The values [challenge] on the enum `LibraryStepKind` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `audience_wait_released_at` on the `goals` table. All the data in the column will be lost.
  - You are about to drop the column `audience_wait_until` on the `goals` table. All the data in the column will be lost.
  - You are about to drop the column `warm_up_id` on the `goals` table. All the data in the column will be lost.
  - You are about to drop the `step_variant_generations` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `step_variants` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `warm_ups` table. If the table is not empty, all the data it contains will be lost.

*/
-- Each enum changes in its own transaction, so the migration never holds one table's lock while it
-- waits for another's, and the running release's writes that touch several tables can't deadlock it.
-- Each takes its table's lock before clearing it, so no row the running release writes meanwhile
-- slips past the clearing and stops the type change.

-- AlterEnum
BEGIN;
LOCK TABLE "content_fixes", "clip_ending_audits" IN ACCESS EXCLUSIVE MODE;
-- No goal gets a quiz deck and its table goes below, so a fix or a clip check aimed at one has
-- nothing left to change.
DELETE FROM "content_fixes" WHERE "unit" = 'warm_up';
DELETE FROM "clip_ending_audits" WHERE "unit" = 'warm_up';
CREATE TYPE "ContentFixUnit_new" AS ENUM ('course', 'chapter', 'lesson', 'item', 'level_test', 'skill', 'source', 'media_asset', 'exam_blueprint', 'item_set', 'word', 'sentence', 'exam_skill_graph', 'language_skill_graph', 'product', 'organization', 'mind_map');
ALTER TABLE "content_fixes" ALTER COLUMN "unit" TYPE "ContentFixUnit_new" USING ("unit"::text::"ContentFixUnit_new");
ALTER TABLE "clip_ending_audits" ALTER COLUMN "unit" TYPE "ContentFixUnit_new" USING ("unit"::text::"ContentFixUnit_new");
ALTER TYPE "ContentFixUnit" RENAME TO "ContentFixUnit_old";
ALTER TYPE "ContentFixUnit_new" RENAME TO "ContentFixUnit";
DROP TYPE "public"."ContentFixUnit_old";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "feedback" IN ACCESS EXCLUSIVE MODE;
-- Field versions are retired, so feedback on one keeps its words and loses its link, as
-- 20261218224015_retire_chapter_cases did.
UPDATE "feedback" SET "context" = "context" - 'contentKind' - 'contentId'
WHERE "context" ->> 'contentKind' = 'stepVariant';
CREATE TYPE "FeedbackContentKind_new" AS ENUM ('course', 'chapter', 'lesson', 'step', 'item', 'media_asset', 'answer_explanation', 'lesson_question', 'plan', 'plan_change');
ALTER TYPE "FeedbackContentKind" RENAME TO "FeedbackContentKind_old";
ALTER TYPE "FeedbackContentKind_new" RENAME TO "FeedbackContentKind";
DROP TYPE "public"."FeedbackContentKind_old";
COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "follow_ups" IN ACCESS EXCLUSIVE MODE;
-- No goal gets a quiz deck, so owed deck work has nothing to run.
DELETE FROM "follow_ups" WHERE "kind" = 'prepare_goal_warm_up';
CREATE TYPE "FollowUpKind_new" AS ENUM ('place_exam_skills', 'refresh_path', 'prepare_goal', 'prepare_goal_lessons', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'grade_mock_essays', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'settle_mock', 'research_goal', 'repair_exam_graph_plans');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";
COMMIT;

-- Chapter cases are retired, and the release before could still write one: retire any lesson it
-- wrote the way 20261218224015_retire_chapter_cases did, so no challenge screen is left.
BEGIN;

CREATE TEMP TABLE retired_lessons ON COMMIT DROP AS
SELECT id FROM library_lessons
WHERE identity_key ~* '(^|:)challenge:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
FOR UPDATE;

UPDATE study_session_blocks SET status = 'skipped', updated_at = now()
WHERE kind = 'learn' AND status = 'active' AND lesson_id IN (SELECT id FROM retired_lessons);

DELETE FROM plan_items WHERE lesson_id IN (SELECT id FROM retired_lessons);
DELETE FROM content_fixes WHERE unit = 'lesson' AND unit_id IN (SELECT id FROM retired_lessons);
DELETE FROM lesson_activity_drafts WHERE lesson_id IN (SELECT id FROM retired_lessons);

UPDATE learning_events SET place = NULL
WHERE kind = 'lesson' AND place IS NOT NULL
  AND content_ids ->> 'lessonId' IN (SELECT id::text FROM retired_lessons);

-- The release before kept `challenges` in other lessons' places; the one now serving ignores it.
UPDATE learning_events SET place = place - 'challenges'
WHERE kind = 'lesson' AND jsonb_typeof(place) = 'object' AND place ? 'challenges';

DELETE FROM saved_lessons WHERE lesson_id IN (SELECT id FROM retired_lessons);

-- Undo restores a whole path. Remove the same lessons from its snapshot and any requested repeats.
CREATE FUNCTION pg_temp.kept_items(items jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(jsonb_agg(item ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(items) WITH ORDINALITY AS entries(item, n)
  WHERE NOT EXISTS (SELECT FROM retired_lessons WHERE id::text = item ->> 'lessonId')
$$;

CREATE FUNCTION pg_temp.kept_settings(settings jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT settings ||
    CASE WHEN jsonb_typeof(settings -> 'lessonRedos') = 'array'
      THEN jsonb_build_object('lessonRedos', pg_temp.kept_items(settings -> 'lessonRedos'))
      ELSE '{}'::jsonb END ||
    CASE WHEN jsonb_typeof(settings -> 'chapterLessons') = 'array'
      THEN jsonb_build_object('chapterLessons', (
        SELECT coalesce(jsonb_agg(
          jsonb_set(choice, '{lessonIds}', (choice -> 'lessonIds') - ARRAY(SELECT id::text FROM retired_lessons))
          ORDER BY n), '[]'::jsonb)
        FROM jsonb_array_elements(settings -> 'chapterLessons') WITH ORDINALITY AS choices(choice, n)
      ))
      ELSE '{}'::jsonb END
$$;

UPDATE plans SET settings = pg_temp.kept_settings(settings)
WHERE settings ?| ARRAY['lessonRedos', 'chapterLessons'] AND EXISTS (SELECT FROM retired_lessons);

UPDATE plan_change_snapshots
SET plan = jsonb_set(jsonb_set(plan, '{items}', pg_temp.kept_items(plan -> 'items')),
                     '{state,settings}', pg_temp.kept_settings(plan #> '{state,settings}'))
WHERE jsonb_typeof(plan -> 'items') = 'array' AND jsonb_typeof(plan #> '{state,settings}') = 'object'
  AND EXISTS (SELECT FROM retired_lessons);

DROP FUNCTION pg_temp.kept_settings(jsonb);
DROP FUNCTION pg_temp.kept_items(jsonb);

DELETE FROM library_lessons WHERE id IN (SELECT id FROM retired_lessons);

COMMIT;

-- AlterEnum
BEGIN;
LOCK TABLE "library_steps" IN ACCESS EXCLUSIVE MODE;
-- A staff fix could also add a challenge screen to an ordinary lesson. The lesson keeps its other
-- screens; what pointed at the challenge goes with it or lets go of it.
DELETE FROM "library_steps" WHERE "kind" = 'challenge';
CREATE TYPE "LibraryStepKind_new" AS ENUM ('hook', 'explanation', 'worked_example', 'check', 'typed_answer', 'spoken_answer', 'activity', 'multiple_choice', 'fill_blank', 'match_columns', 'vocabulary', 'reading', 'reply', 'listening', 'translation', 'alphabet', 'summary');
ALTER TABLE "library_steps" ALTER COLUMN "kind" TYPE "LibraryStepKind_new" USING ("kind"::text::"LibraryStepKind_new");
ALTER TYPE "LibraryStepKind" RENAME TO "LibraryStepKind_old";
ALTER TYPE "LibraryStepKind_new" RENAME TO "LibraryStepKind";
DROP TYPE "public"."LibraryStepKind_old";
COMMIT;

-- The field-version tables and the goal columns drop in separate transactions: dropping a field-version table locks `library_steps`, and
-- the running release reads `goals` before `library_steps` when it publishes a lesson, so holding
-- both in one transaction can deadlock with it.
BEGIN;
DROP TABLE "step_variant_generations";
DROP TABLE "step_variants";
DROP TYPE "StepVariantKind";
COMMIT;

BEGIN;
ALTER TABLE "goals" DROP COLUMN "audience_wait_released_at",
DROP COLUMN "audience_wait_until",
DROP COLUMN "warm_up_id";
DROP TABLE "warm_ups";
DROP TYPE "WarmUpStatus";
COMMIT;
