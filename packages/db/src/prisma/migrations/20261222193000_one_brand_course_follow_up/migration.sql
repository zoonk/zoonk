-- Every course a company asks for is owed as `write_brand_course`, whoever it's for. The other kind
-- never reached production.
DELETE FROM "follow_ups" WHERE "kind" = 'answer_brand_problem';

-- AlterEnum
BEGIN;
CREATE TYPE "FollowUpKind_new" AS ENUM ('place_exam_skills', 'refresh_path', 'prepare_goal', 'prepare_goal_lessons', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'draw_tutor_figure', 'remember_onboarding', 'check_daily_insight', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'grade_mock_essays', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'settle_mock', 'research_goal', 'repair_exam_graph_plans', 'read_brand_document', 'write_brand_course', 'rewrite_lessons', 'read_jobs_page');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" TYPE "FollowUpKind_new" USING ("kind"::text::"FollowUpKind_new");
ALTER TYPE "FollowUpKind" RENAME TO "FollowUpKind_old";
ALTER TYPE "FollowUpKind_new" RENAME TO "FollowUpKind";
DROP TYPE "public"."FollowUpKind_old";
COMMIT;
