-- These let the release before the exams write readings and pages its own way. Dropped first: PostgreSQL
-- lets a column go while a function still reads it, and every new reading would then fail.
DROP TRIGGER written_exam_joined ON "exam_blueprints";
DROP TRIGGER reading_exam_moved ON "exam_blueprints";
DROP TRIGGER made_page_joined ON "courses";
DROP FUNCTION join_written_exam();
DROP FUNCTION move_reading_exam();
DROP FUNCTION join_made_page();
DROP FUNCTION exam_key_of(exam_blueprints);
DROP FUNCTION exam_words_key(text);

DROP TABLE "academy_writes";
DROP TABLE "product_use_words";
DROP TABLE "product_uses";

DELETE FROM "follow_ups" WHERE "kind" = 'write_academy';
ALTER TABLE "follow_ups" ALTER COLUMN "kind" SET DATA TYPE text;
DROP TYPE "FollowUpKind";
CREATE TYPE "FollowUpKind" AS ENUM('place_exam_skills', 'refresh_path', 'prepare_goal', 'prepare_goal_lessons', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'draw_tutor_figure', 'remember_onboarding', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'grade_mock_essays', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'expire_person_page', 'find_role_brands', 'keep_google_photo', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'settle_mock', 'research_goal', 'repair_exam_graph_plans', 'read_brand_document', 'write_brand_course', 'rewrite_lessons', 'read_jobs_page', 'draft_company_lesson');
ALTER TABLE "follow_ups" ALTER COLUMN "kind" SET DATA TYPE "FollowUpKind" USING "kind"::"FollowUpKind";

ALTER TABLE "academy_courses" DROP COLUMN "line", DROP COLUMN "plan", DROP COLUMN "asked_id", DROP COLUMN "picture_attempts";
ALTER TABLE "brand_pages" DROP COLUMN "example";
ALTER TABLE "brand_problems" DROP COLUMN "answerable", DROP COLUMN "model", DROP COLUMN "prompt_version", DROP COLUMN "run_id", DROP COLUMN "generated_at";
ALTER TABLE "brand_sites" DROP COLUMN "academy_mailed_at";
ALTER TABLE "onboarding_drafts" DROP COLUMN "reader_language", DROP COLUMN "brand_hold_id";
ALTER TABLE "exam_blueprints" DROP COLUMN "identity_key", DROP COLUMN "name", DROP COLUMN "country";
ALTER TABLE "organizations" DROP COLUMN "topic_attempts", DROP COLUMN "topics_owed_at";
ALTER TABLE "product_words" DROP COLUMN "about";
ALTER TABLE "products" DROP COLUMN "word_attempts", DROP COLUMN "words_owed_at";

ALTER TABLE "courses" DROP CONSTRAINT "courses_exam_page_has_exam", DROP COLUMN "exam_blueprint_id", ADD CONSTRAINT "courses_exam_page_has_exam" CHECK (CASE WHEN format = 'exam'::"CourseFormat" THEN exam_id IS NOT NULL OR listed_as_id IS NOT NULL ELSE exam_id IS NULL END);
