-- The search functions come first because indexes call them. Triggers and built-in rows are at the end: the schema can't express those.
CREATE OR REPLACE FUNCTION public.library_search_config(language text)
 RETURNS regconfig
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
RETURN CASE split_part(lower(language), '-'::text, 1) WHEN 'da'::text THEN 'danish'::regconfig WHEN 'de'::text THEN 'german'::regconfig WHEN 'en'::text THEN 'english'::regconfig WHEN 'es'::text THEN 'spanish'::regconfig WHEN 'fi'::text THEN 'finnish'::regconfig WHEN 'fr'::text THEN 'french'::regconfig WHEN 'hu'::text THEN 'hungarian'::regconfig WHEN 'it'::text THEN 'italian'::regconfig WHEN 'nb'::text THEN 'norwegian'::regconfig WHEN 'nl'::text THEN 'dutch'::regconfig WHEN 'no'::text THEN 'norwegian'::regconfig WHEN 'pt'::text THEN 'portuguese'::regconfig WHEN 'ro'::text THEN 'romanian'::regconfig WHEN 'ru'::text THEN 'russian'::regconfig WHEN 'sv'::text THEN 'swedish'::regconfig WHEN 'tr'::text THEN 'turkish'::regconfig ELSE 'simple'::regconfig END;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.library_search_vector(language text, parts text[])
 RETURNS tsvector
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
RETURN (to_tsvector(library_search_config(language), array_to_string(parts, ' '::text)) || to_tsvector(library_search_config(language), translate(lower(array_to_string(parts, ' '::text)), 'áàâãäåāăąçćčďéèêëēėęěíìîïīįñńňóòôõöōőŕřśšşťúùûüūůűųýÿźžż'::text, 'aaaaaaaaacccdeeeeeeeeiiiiiinnnooooooorrssstuuuuuuuuyyzzz'::text)));--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.owe_changed_exam_wording()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  UPDATE exam_blueprint_words SET wording_due = true
  WHERE exam_blueprint_id = NEW.id AND registered AND NOT wording_due;
  RETURN NULL;
END;
$function$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.require_block_finish_day()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
$function$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.record_tutor_question_activity()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  INSERT INTO tutor_question_activity (question_id, user_id, goal_id, conversation_id, asked_at)
  SELECT NEW.id, t.user_id, NEW.goal_id, CASE WHEN t.kind = 'plan' THEN t.id END, NEW.created_at
  FROM lesson_question_threads t WHERE t.id = NEW.thread_id;
  RETURN NEW;
END
$function$;--> statement-breakpoint
CREATE TYPE "AcademyCourseKind" AS ENUM('idea', 'howTo');--> statement-breakpoint
CREATE TYPE "AddressForm" AS ENUM('feminine', 'masculine', 'neutral');--> statement-breakpoint
CREATE TYPE "AttemptEvidence" AS ENUM('independent', 'guided', 'replay');--> statement-breakpoint
CREATE TYPE "BrandBillNoticeKind" AS ENUM('limitNear', 'limitReached', 'usageJump', 'paymentFailed');--> statement-breakpoint
CREATE TYPE "BrandChargeKind" AS ENUM('ai', 'lesson');--> statement-breakpoint
CREATE TYPE "BrandClaimOutcome" AS ENUM('granted', 'kept');--> statement-breakpoint
CREATE TYPE "BrandClaimProof" AS ENUM('email', 'tag', 'file', 'dns', 'link');--> statement-breakpoint
CREATE TYPE "BrandDocumentAudience" AS ENUM('public', 'team');--> statement-breakpoint
CREATE TYPE "BrandDocumentOrigin" AS ENUM('site', 'upload', 'github');--> statement-breakpoint
CREATE TYPE "BrandDocumentProblem" AS ENUM('blocked', 'notFound', 'empty', 'unsupported', 'tooBig', 'pagesUnread');--> statement-breakpoint
CREATE TYPE "BrandDocumentState" AS ENUM('owed', 'reading', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "BrandDocumentTopic" AS ENUM('product', 'culture');--> statement-breakpoint
CREATE TYPE "BrandOpeningStatus" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "BrandSiteState" AS ENUM('reading', 'ready', 'unreadable', 'needsProof', 'refused', 'found', 'draft');--> statement-breakpoint
CREATE TYPE "BuddyGlasses" AS ENUM('round', 'star', 'aviator', 'cat_eye', 'retro', 'monocle', 'diamond', 'heart', 'shutter', 'half_moon', 'goggles', 'hexagon', 'flip_up');--> statement-breakpoint
CREATE TYPE "BuddyKind" AS ENUM('zu', 'noodle', 'beep', 'otto');--> statement-breakpoint
CREATE TYPE "CefrLevel" AS ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2');--> statement-breakpoint
CREATE TYPE "CertificateKind" AS ENUM('course', 'language_level');--> statement-breakpoint
CREATE TYPE "CodeRunStop" AS ENUM('done', 'error', 'timeout', 'too_much_output', 'unavailable');--> statement-breakpoint
CREATE TYPE "ContentAudience" AS ENUM('practitioner');--> statement-breakpoint
CREATE TYPE "ContentFixStatus" AS ENUM('proposed', 'applied', 'rejected', 'stale', 'approved', 'withdrawn');--> statement-breakpoint
CREATE TYPE "ContentFixUnit" AS ENUM('course', 'chapter', 'lesson', 'item', 'level_test', 'skill', 'source', 'media_asset', 'exam_blueprint', 'item_set', 'word', 'sentence', 'exam_skill_graph', 'language_skill_graph', 'product', 'organization', 'mind_map', 'brand_page', 'brand_document', 'brand_opening', 'brand_problem');--> statement-breakpoint
CREATE TYPE "ContentReviewStatus" AS ENUM('open', 'rewritten', 'dismissed');--> statement-breakpoint
CREATE TYPE "CourseFormat" AS ENUM('coding', 'core', 'exam', 'instrument', 'language', 'personalized', 'practical', 'question');--> statement-breakpoint
CREATE TYPE "CourseLevel" AS ENUM('overview', 'beginner', 'intermediate', 'advanced');--> statement-breakpoint
CREATE TYPE "CourseWeightsStatus" AS ENUM('found', 'unknown');--> statement-breakpoint
CREATE TYPE "FeedbackContentKind" AS ENUM('course', 'chapter', 'lesson', 'step', 'item', 'media_asset', 'answer_explanation', 'lesson_question', 'plan', 'plan_change');--> statement-breakpoint
CREATE TYPE "FeedbackStatus" AS ENUM('new', 'read', 'replied');--> statement-breakpoint
CREATE TYPE "FollowUpKind" AS ENUM('place_exam_skills', 'refresh_path', 'prepare_goal', 'prepare_goal_lessons', 'judge_goal_audience', 'prepare_mock_supply', 'prepare_placement_items', 'prepare_level_test_bank', 'replenish_level_test_checks', 'rebuild_goal_curriculum', 'write_lesson', 'write_second_take', 'classify_mistake_cause', 'find_mistake_pattern', 'suggest_profile_tools', 'draw_tutor_figure', 'remember_onboarding', 'check_fact_sensitivity', 'voice_word', 'check_speech_clip', 'grade_mock_essays', 'write_speaking_paper', 'review_alphabet_lesson', 'check_upload_visibility', 'read_upload', 'answer_research_upload', 'end_web_plus_beside_store', 'ask_to_cancel_second_store_plus', 'settle_session_day', 'settle_test_out_plans', 'make_chapter_mind_map', 'make_mind_map', 'prepare_content_fix_media', 'voice_content_fix', 'write_sentence_orders', 'update_lessons_showing', 'catch_up_mock_replan', 'settle_mock', 'research_goal', 'repair_exam_graph_plans', 'read_brand_document', 'write_brand_course', 'rewrite_lessons', 'read_jobs_page', 'write_academy');--> statement-breakpoint
CREATE TYPE "GenerationStatus" AS ENUM('pending', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "GoalAudienceChoice" AS ENUM('general', 'practitioner');--> statement-breakpoint
CREATE TYPE "GoalKind" AS ENUM('learn', 'explain', 'language', 'exam');--> statement-breakpoint
CREATE TYPE "GoalStatus" AS ENUM('active', 'paused', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "ItemFormat" AS ENUM('multiple_choice', 'true_false', 'typed', 'spoken', 'essay', 'match_pairs', 'order', 'numeric');--> statement-breakpoint
CREATE TYPE "ItemSetKind" AS ENUM('text', 'chart', 'case', 'audio');--> statement-breakpoint
CREATE TYPE "LanguageConversationKind" AS ENUM('practice', 'checkpoint', 'speaking_mock', 'exam_speaking');--> statement-breakpoint
CREATE TYPE "LanguageConversationStatus" AS ENUM('ready', 'completed');--> statement-breakpoint
CREATE TYPE "LanguageSkill" AS ENUM('reading', 'listening', 'speaking', 'writing');--> statement-breakpoint
CREATE TYPE "LearnerConditionKind" AS ENUM('adhd', 'autism', 'dyslexia', 'dyscalculia', 'blind_or_low_vision', 'color_blind', 'deaf_or_hard_of_hearing', 'speech', 'motor', 'anxiety', 'other');--> statement-breakpoint
CREATE TYPE "LearnerMindMapOrigin" AS ENUM('made', 'reused', 'saved');--> statement-breakpoint
CREATE TYPE "LearnerMindMapStatus" AS ENUM('reading', 'linked', 'refused', 'notDrawn', 'failed');--> statement-breakpoint
CREATE TYPE "LearnerSourceOrigin" AS ENUM('upload', 'research');--> statement-breakpoint
CREATE TYPE "LearningEventKind" AS ENUM('lesson', 'review', 'questions', 'mock', 'checkpoint', 'session', 'explanation', 'conversation');--> statement-breakpoint
CREATE TYPE "LessonQualityOutcome" AS ENUM('needsFix', 'passed');--> statement-breakpoint
CREATE TYPE "LessonQualityPhase" AS ENUM('codeCheck', 'firstReview', 'practiceLoss');--> statement-breakpoint
CREATE TYPE "LessonQuestionContextKind" AS ENUM('lesson', 'step', 'answer', 'chapter', 'plan', 'mock', 'subject', 'item', 'call');--> statement-breakpoint
CREATE TYPE "LessonQuestionStatus" AS ENUM('pending', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "LessonScreenSuggestion" AS ENUM('simpler', 'deeper', 'example');--> statement-breakpoint
CREATE TYPE "LibraryVisibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "LiveCallEndReason" AS ENUM('learner', 'deadline', 'reconnect', 'takeover', 'completion', 'failed');--> statement-breakpoint
CREATE TYPE "LiveCallState" AS ENUM('reserved', 'starting', 'live', 'ended');--> statement-breakpoint
CREATE TYPE "MasteryState" AS ENUM('new', 'learning', 'solid', 'mastered');--> statement-breakpoint
CREATE TYPE "MaterialIntent" AS ENUM('exam', 'understand');--> statement-breakpoint
CREATE TYPE "MediaKind" AS ENUM('image', 'audio');--> statement-breakpoint
CREATE TYPE "MemoryCategory" AS ENUM('goals', 'background', 'routine', 'preferences', 'learning', 'context');--> statement-breakpoint
CREATE TYPE "MemoryFactStatus" AS ENUM('active', 'superseded', 'deleted');--> statement-breakpoint
CREATE TYPE "MemoryOrigin" AS ENUM('said', 'noticed');--> statement-breakpoint
CREATE TYPE "MilestoneKind" AS ENUM('badge', 'belt', 'glasses', 'buddy_stage');--> statement-breakpoint
CREATE TYPE "MistakeCause" AS ENUM('gap', 'misread', 'trap', 'time', 'guess');--> statement-breakpoint
CREATE TYPE "MistakePatternKind" AS ENUM('pattern', 'typos');--> statement-breakpoint
CREATE TYPE "MistakeStatus" AS ENUM('open', 'fixed');--> statement-breakpoint
CREATE TYPE "MockExamStatus" AS ENUM('active', 'finished', 'handedIn');--> statement-breakpoint
CREATE TYPE "NewsletterSource" AS ENUM('blog', 'site', 'app');--> statement-breakpoint
CREATE TYPE "OnboardingDraftStatus" AS ENUM('understanding', 'understood', 'failed');--> statement-breakpoint
CREATE TYPE "PlanChangeStatus" AS ENUM('proposed', 'applied', 'declined', 'undone', 'replaced');--> statement-breakpoint
CREATE TYPE "PlanItemKind" AS ENUM('lesson', 'chapter', 'checkpoint', 'boss', 'practice');--> statement-breakpoint
CREATE TYPE "PlanItemStatus" AS ENUM('todo', 'done', 'skipped', 'tested_out');--> statement-breakpoint
CREATE TYPE "PlanSetupTask" AS ENUM('placement', 'notice');--> statement-breakpoint
CREATE TYPE "ProfileAnswerOutcome" AS ENUM('answered', 'declined');--> statement-breakpoint
CREATE TYPE "ProfileQuestion" AS ENUM('work', 'tools', 'studies', 'watch', 'listen', 'play', 'read', 'activities', 'conditions', 'learning_support', 'address_form');--> statement-breakpoint
CREATE TYPE "PushPlatform" AS ENUM('ios', 'android');--> statement-breakpoint
CREATE TYPE "ReadingScript" AS ENUM('Cyrl', 'Latn');--> statement-breakpoint
CREATE TYPE "ResearchUploadReason" AS ENUM('no_official_source', 'unverified', 'class_material');--> statement-breakpoint
CREATE TYPE "SavedMindMapKind" AS ENUM('chapter', 'lesson');--> statement-breakpoint
CREATE TYPE "SayingSource" AS ENUM('onboarding', 'settings', 'buddy');--> statement-breakpoint
CREATE TYPE "SkillMainMode" AS ENUM('spoken_interaction', 'listening', 'reading', 'writing');--> statement-breakpoint
CREATE TYPE "SourceKind" AS ENUM('official', 'secondary', 'upload');--> statement-breakpoint
CREATE TYPE "SourceLookupKind" AS ENUM('law', 'guideline');--> statement-breakpoint
CREATE TYPE "SourceReadState" AS ENUM('owed', 'read', 'failed');--> statement-breakpoint
CREATE TYPE "SpokenTakeLabel" AS ENUM('understandable', 'not_understandable', 'unusable');--> statement-breakpoint
CREATE TYPE "SpokenTakeSurface" AS ENUM('lesson', 'replay', 'review');--> statement-breakpoint
CREATE TYPE "StaffJobItemStatus" AS ENUM('queued', 'running', 'drafted', 'skipped', 'failed');--> statement-breakpoint
CREATE TYPE "LibraryStepKind" AS ENUM('hook', 'explanation', 'worked_example', 'check', 'typed_answer', 'spoken_answer', 'activity', 'multiple_choice', 'fill_blank', 'match_columns', 'vocabulary', 'reading', 'reply', 'listening', 'translation', 'alphabet', 'summary');--> statement-breakpoint
CREATE TYPE "StudyBlockKind" AS ENUM('review', 'learn', 'practice', 'produce', 'checkpoint');--> statement-breakpoint
CREATE TYPE "StudyBlockStatus" AS ENUM('active', 'completed', 'skipped');--> statement-breakpoint
CREATE TYPE "SubscriptionProvider" AS ENUM('stripe', 'google', 'apple', 'zoonk');--> statement-breakpoint
CREATE TYPE "TargetCutoffStatus" AS ENUM('found', 'unknown');--> statement-breakpoint
CREATE TYPE "TeachingChangeStatus" AS ENUM('proposed', 'applied', 'undone');--> statement-breakpoint
CREATE TYPE "TutorFigureStatus" AS ENUM('drawing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "TutorThreadKind" AS ENUM('lesson', 'chapter', 'plan', 'mock', 'subject', 'item', 'call');--> statement-breakpoint
CREATE TYPE "UsageKind" AS ENUM('lesson_start', 'explanation', 'goal', 'tutor_message', 'upload', 'conversation', 'assist', 'mind_map', 'outline', 'mock_questions', 'code_run');--> statement-breakpoint
CREATE TABLE "access_records" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"ip_address" text,
	"created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account_deletions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"deleted_at" timestamp(3) DEFAULT now() NOT NULL,
	"analytics_removed_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp(3),
	"refresh_token_expires_at" timestamp(3),
	"scope" text,
	"password" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"inviter_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"home_put_away" text[] DEFAULT '{}'::text[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"logo_owed_at" timestamp(3) DEFAULT now(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"metadata" text,
	"kind" text DEFAULT 'brand' NOT NULL,
	"domain" text,
	"website" text,
	"description" text,
	"stripe_customer_id" text
);
--> statement-breakpoint
CREATE TABLE "passkeys" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text,
	"public_key" text NOT NULL,
	"user_id" uuid NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp(3) DEFAULT now(),
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "restore_keys" (
	"id" text PRIMARY KEY,
	"public_key" bytea NOT NULL,
	"session_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"expires_at" timestamp(3) NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" uuid NOT NULL,
	"impersonated_by" uuid,
	"active_organization_id" uuid
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"plan" text NOT NULL,
	"provider" "SubscriptionProvider" DEFAULT 'stripe'::"SubscriptionProvider" NOT NULL,
	"reference_id" uuid NOT NULL,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"status" text DEFAULT 'incomplete',
	"period_start" timestamp(3),
	"period_end" timestamp(3),
	"trial_start" timestamp(3),
	"trial_end" timestamp(3),
	"cancel_at_period_end" boolean DEFAULT false,
	"cancel_at" timestamp(3),
	"canceled_at" timestamp(3),
	"ended_at" timestamp(3),
	"seats" integer,
	"billing_interval" text,
	"stripe_schedule_id" text,
	"provider_subscription_id" text,
	"provider_transaction_id" text,
	"provider_product_id" text,
	"provider_environment" text,
	"provider_signed_at" timestamp(3),
	"provider_event_id" text,
	"provider_acknowledged" boolean,
	"user_id" uuid,
	CONSTRAINT "subscriptions_apple_provider_subscription_id_check" CHECK (((provider <> 'apple'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))),
	CONSTRAINT "subscriptions_apple_user_id_check" CHECK (((provider <> 'apple'::"SubscriptionProvider") OR (user_id IS NOT NULL))),
	CONSTRAINT "subscriptions_google_provider_subscription_id_check" CHECK (((provider <> 'google'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))),
	CONSTRAINT "subscriptions_google_user_id_check" CHECK (((provider <> 'google'::"SubscriptionProvider") OR (user_id IS NOT NULL))),
	CONSTRAINT "subscriptions_user_reference_matches_check" CHECK (((user_id IS NULL) OR (user_id = reference_id)))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"role" text,
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp(3),
	"analytics_disabled" boolean DEFAULT false NOT NULL,
	"stripe_customer_id" text,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"username" text
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_calls" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"task" text NOT NULL,
	"model" text NOT NULL,
	"requested_model" text NOT NULL,
	"provider" text NOT NULL,
	"service_tier" varchar(10),
	"credential" varchar(10),
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"trace_id" text,
	"user_id" uuid,
	"goal_id" uuid,
	"content_scope" varchar(10) NOT NULL,
	"payer_organization_id" uuid,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"reasoning_tokens" integer DEFAULT 0 NOT NULL,
	"audio_seconds" double precision,
	"characters" integer,
	"images" integer,
	"cost_usd" double precision,
	"gateway_cost_usd" double precision,
	"latency_ms" integer NOT NULL,
	"failed" boolean,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_failure_dismissals" (
	"workflow" text,
	"target_id" uuid,
	"run" text,
	"dismissed_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "ai_failure_dismissals_pkey" PRIMARY KEY("workflow","target_id","run")
);
--> statement-breakpoint
CREATE TABLE "anonymous_exam_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"exam_blueprint_id" uuid NOT NULL,
	"score" double precision NOT NULL,
	"scale" text NOT NULL,
	"max_score" double precision,
	"estimate_low" double precision NOT NULL,
	"estimate_high" double precision NOT NULL,
	"reported_on" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anonymous_first_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"item_id" uuid NOT NULL,
	"is_correct" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anonymous_level_tests" (
	"id" uuid PRIMARY KEY,
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10) NOT NULL,
	"bank_run_id" text NOT NULL,
	"start_score" double precision NOT NULL,
	"answers" jsonb NOT NULL,
	"questions" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anonymous_mock_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"exam_blueprint_id" uuid NOT NULL,
	"mock_key" uuid NOT NULL,
	"learner_key" uuid NOT NULL,
	"finished_on" date NOT NULL,
	"duration_ms" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "academy_courses" (
	"course_id" uuid PRIMARY KEY,
	"language" varchar(10) NOT NULL,
	"line" text NOT NULL,
	"plan" jsonb NOT NULL,
	"original_id" uuid,
	"shelf_id" uuid,
	"kind" "AcademyCourseKind",
	"position" smallint,
	"hidden_at" timestamp(3),
	"product_id" uuid,
	"asked_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "academy_shelf_titles" (
	"shelf_id" uuid,
	"language" varchar(10),
	"title" text NOT NULL,
	CONSTRAINT "academy_shelf_titles_pkey" PRIMARY KEY("shelf_id","language")
);
--> statement-breakpoint
CREATE TABLE "academy_shelves" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "academy_writes" (
	"product_id" uuid,
	"language" varchar(10),
	"status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"run_id" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "academy_writes_pkey" PRIMARY KEY("product_id","language")
);
--> statement-breakpoint
CREATE TABLE "brand_bill_notices" (
	"period_id" uuid,
	"kind" "BrandBillNoticeKind",
	"sent_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "brand_bill_notices_pkey" PRIMARY KEY("period_id","kind")
);
--> statement-breakpoint
CREATE TABLE "brand_charges" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"kind" "BrandChargeKind" NOT NULL,
	"source_key" text NOT NULL,
	"period_id" uuid NOT NULL,
	"amount_micros" integer NOT NULL,
	"lesson_id" uuid,
	"occurred_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_claim_disputes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"proof" "BrandClaimProof" NOT NULL,
	"outcome" "BrandClaimOutcome",
	"settled_at" timestamp(3),
	"settled_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_document_sources" (
	"document_id" uuid,
	"source_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "brand_document_sources_pkey" PRIMARY KEY("document_id","source_id")
);
--> statement-breakpoint
CREATE TABLE "brand_documents" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"origin" "BrandDocumentOrigin" NOT NULL,
	"audience" "BrandDocumentAudience" DEFAULT 'public'::"BrandDocumentAudience" NOT NULL,
	"topic" "BrandDocumentTopic" DEFAULT 'product'::"BrandDocumentTopic" NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"is_main" boolean DEFAULT false NOT NULL,
	"proved_domain" text,
	"proof" "BrandClaimProof",
	"proved_at" timestamp(3),
	"findings" jsonb,
	"replacement_url" text,
	"replacement_title" text,
	"state" "BrandDocumentState" DEFAULT 'owed'::"BrandDocumentState" NOT NULL,
	"problem" "BrandDocumentProblem",
	"unread_pages" integer[] DEFAULT '{}'::integer[],
	"pages_read" jsonb,
	"run_id" text,
	"pages_found" integer,
	"read_at" timestamp(3),
	"next_read_at" timestamp(3),
	"archived_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_domains" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"challenge" text NOT NULL,
	"proved_at" timestamp(3),
	"verified_at" timestamp(3),
	"remove_owed_at" timestamp(3),
	"checked_at" timestamp(3),
	"failing_since" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_guest_shared_days" (
	"day" date PRIMARY KEY,
	"spent_micros" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_guest_spend_days" (
	"organization_id" uuid,
	"day" date,
	"spent_micros" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "brand_guest_spend_days_pkey" PRIMARY KEY("organization_id","day")
);
--> statement-breakpoint
CREATE TABLE "brand_handover_agreements" (
	"handover_id" uuid,
	"user_id" uuid,
	"consented_at" timestamp(3),
	"followed_at" timestamp(3),
	"follow_agreed_at" timestamp(3),
	"news_seen_at" timestamp(3),
	CONSTRAINT "brand_handover_agreements_pkey" PRIMARY KEY("handover_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "brand_handover_people" (
	"handover_id" uuid,
	"user_id" uuid,
	"role" text NOT NULL,
	CONSTRAINT "brand_handover_people_pkey" PRIMARY KEY("handover_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "brand_handovers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"hidden_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"dispute_id" uuid,
	"claim_proof" "BrandClaimProof",
	"undone_at" timestamp(3),
	"swept_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_holds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"work_key" text NOT NULL,
	"organization_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"user_id" uuid,
	"goal_id" uuid,
	"lesson_id" uuid,
	"held_micros" integer NOT NULL,
	"settled_micros" integer,
	"settled_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_openings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"place" text,
	"team" text,
	"apply_url" text NOT NULL,
	"posting_url" text,
	"asks" jsonb DEFAULT '[]' NOT NULL,
	"applicants_know" text,
	"source_id" uuid,
	"source_hash" text,
	"status" "BrandOpeningStatus" DEFAULT 'open'::"BrandOpeningStatus" NOT NULL,
	"course_id" uuid,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"edited_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_pages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"line" text,
	"example" text NOT NULL,
	"product_lines" jsonb DEFAULT '[]' NOT NULL,
	"edited_at" timestamp(3),
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"question" text,
	"explorer" jsonb
);
--> statement-breakpoint
CREATE TABLE "brand_past_addresses" (
	"slug" text PRIMARY KEY,
	"organization_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_people" (
	"organization_id" uuid,
	"user_id" uuid,
	"consented_at" timestamp(3),
	"followed_at" timestamp(3),
	"follow_agreed_at" timestamp(3),
	"news_seen_at" timestamp(3),
	"current_goal_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "brand_people_pkey" PRIMARY KEY("organization_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "brand_periods" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"starts_at" timestamp(3) NOT NULL,
	"ends_at" timestamp(3) NOT NULL,
	"reserved_micros" bigint DEFAULT 0 NOT NULL,
	"settled_micros" bigint DEFAULT 0 NOT NULL,
	"closed_at" timestamp(3),
	"billed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_problem_products" (
	"problem_id" uuid,
	"product_id" uuid,
	"line" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "brand_problem_products_pkey" PRIMARY KEY("problem_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "brand_problems" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"identity_key" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"answerable" boolean NOT NULL,
	"course_id" uuid,
	"ticket_count" integer DEFAULT 0 NOT NULL,
	"typed_count" integer DEFAULT 0 NOT NULL,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"merged_into_id" uuid,
	"starter_position" smallint,
	"published_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "brand_sites" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"state" "BrandSiteState" DEFAULT 'reading'::"BrandSiteState" NOT NULL,
	"site_kind" text,
	"run_id" text,
	"color" varchar(7),
	"languages" text[],
	"linked_sites" text[] DEFAULT '{}'::text[],
	"preview_key" text NOT NULL,
	"claimed_at" timestamp(3),
	"claim_proof" "BrandClaimProof",
	"removed_at" timestamp(3),
	"pays_job_prep" boolean DEFAULT false NOT NULL,
	"monthly_limit_micros" bigint,
	"tools_see_team" boolean DEFAULT false NOT NULL,
	"jobs_url" text,
	"jobs_hash" text,
	"jobs_read_at" timestamp(3),
	"first_opened_at" timestamp(3),
	"prospected_at" timestamp(3),
	"academy_mailed_at" timestamp(3),
	"setup_reminded_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "CertificateKind" NOT NULL,
	"key" text NOT NULL,
	"code" varchar(12) NOT NULL,
	"goal_id" uuid,
	"course_id" uuid,
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10),
	"level" varchar(2),
	"course_level" "CourseLevel",
	"title" text,
	"details" jsonb DEFAULT '{}' NOT NULL,
	"completed_on" date NOT NULL,
	"shown_at" timestamp(3),
	"issued_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_runs" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"language" text NOT NULL,
	"input" text[] DEFAULT '{}'::text[],
	"sandbox_name" text NOT NULL,
	"stop" "CodeRunStop",
	"output" text,
	"error_output" text,
	"started_at" timestamp(3) NOT NULL,
	"finished_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "content_fixes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"status" "ContentFixStatus" DEFAULT 'proposed'::"ContentFixStatus" NOT NULL,
	"batch_id" uuid NOT NULL,
	"unit" "ContentFixUnit" NOT NULL,
	"unit_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"changes" jsonb NOT NULL,
	"effects" jsonb NOT NULL,
	"feedback_id" uuid,
	"reverts_id" uuid,
	"proposer_id" uuid,
	"proposer_client_id" text NOT NULL,
	"organization_id" uuid,
	"request_key" text,
	"request_kept" text[] DEFAULT '{}'::text[],
	"decider_id" uuid,
	"decided_at" timestamp(3),
	"stale_reason" text,
	"approval_challenge" text,
	"approval_expires_at" timestamp(3),
	"voice_owed_at" timestamp(3),
	"media_unconfirmed" boolean DEFAULT false NOT NULL,
	"media" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_categories" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"course_id" uuid NOT NULL,
	"category" varchar(50) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_families" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"audience" "ContentAudience",
	"country" varchar(2),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"family_id" uuid,
	"organization_id" uuid,
	"user_id" uuid,
	"product_id" uuid,
	"product_release_id" uuid,
	"uncomparable_release_id" uuid,
	"uncomparable_notes_hash" text,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"format" "CourseFormat" DEFAULT 'core'::"CourseFormat" NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp(3),
	"language" varchar(10) NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"description" text,
	"landing_page" jsonb,
	"target_language" varchar(10),
	"image_url" text,
	"instrument" varchar(20),
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"outline_status" "GenerationStatus",
	"outline_run_id" text,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"details_model" text,
	"details_prompt_version" text,
	"details_run_id" text,
	"details_generated_at" timestamp(3),
	"icon_model" text,
	"icon_prompt_version" text,
	"icon_run_id" text,
	"icon_generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "courses_team_teaches_no_language" CHECK (((visibility = 'public'::"LibraryVisibility") OR (user_id IS NOT NULL) OR (target_language IS NULL))),
	"listed_as_id" uuid
);
--> statement-breakpoint
CREATE TABLE "data_tables" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"request_key" text NOT NULL,
	"publisher" text NOT NULL,
	"publication" text NOT NULL,
	"title" text,
	"measure" text NOT NULL,
	"population" text,
	"geography" text,
	"period" text NOT NULL,
	"unit" text,
	"language" varchar(10) NOT NULL,
	"url" text,
	"source_id" uuid,
	"source_hash" text,
	"cells" jsonb,
	"observations" jsonb,
	"checked_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_lesson_data_tables" (
	"lesson_id" uuid,
	"data_table_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "library_lesson_data_tables_pkey" PRIMARY KEY("lesson_id","data_table_id")
);
--> statement-breakpoint
CREATE TABLE "evaluation_runs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"task" text NOT NULL,
	"model" text NOT NULL,
	"requested_model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"user_id" uuid,
	"goal_id" uuid,
	"content_scope" varchar(10) NOT NULL,
	"trace_id" text,
	"input" jsonb,
	"input_hash" text NOT NULL,
	"answers" jsonb NOT NULL,
	"latency_ms" integer NOT NULL,
	"run_id" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_results" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"exam_blueprint_id" uuid,
	"exam_name" text NOT NULL,
	"exam_date" date,
	"score" double precision,
	"scale" text,
	"max_score" double precision,
	"passed" boolean,
	"estimate_low" double precision,
	"estimate_high" double precision,
	"mocks_taken" smallint DEFAULT 0 NOT NULL,
	"reported_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mock_exam_answers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"mock_exam_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"answer" jsonb,
	"flagged" boolean DEFAULT false NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"changes" smallint DEFAULT 0 NOT NULL,
	"revision" uuid,
	"edit_writer" uuid,
	"edit_order" integer,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mock_exams" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"block_id" uuid,
	"exam_blueprint_id" uuid,
	"status" "MockExamStatus" DEFAULT 'active'::"MockExamStatus" NOT NULL,
	"conditions" jsonb NOT NULL,
	"section_index" smallint DEFAULT 0 NOT NULL,
	"section_started_at" timestamp(3) NOT NULL,
	"started_at" timestamp(3) DEFAULT now() NOT NULL,
	"finished_at" timestamp(3),
	"result" jsonb,
	"verdicts" jsonb,
	"listening_plays" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mock_item_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"item_id" uuid,
	"mock_exam_id" uuid NOT NULL,
	"section" smallint NOT NULL,
	"spent_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "writing_admissions" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"extra" boolean NOT NULL,
	"item_ids" uuid[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid,
	"email" text,
	"message" text NOT NULL,
	"context" jsonb DEFAULT '{}' NOT NULL,
	"status" "FeedbackStatus" DEFAULT 'new'::"FeedbackStatus" NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "follow_ups" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "FollowUpKind" NOT NULL,
	"key" text NOT NULL,
	"input" jsonb NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"requested_at" timestamp(3) DEFAULT now() NOT NULL,
	"failed_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"audience" "ContentAudience",
	"audience_choice" "GoalAudienceChoice",
	"audience_judged_practitioner" boolean,
	"audience_evidence_hash" text,
	"audience_claim_id" text,
	"audience_build_started_at" timestamp(3),
	"subject_is_discipline" boolean NOT NULL,
	"requested_mock" jsonb,
	"content_country" varchar(2),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "GoalKind" NOT NULL,
	"status" "GoalStatus" DEFAULT 'active'::"GoalStatus" NOT NULL,
	"prompt" text NOT NULL,
	"display_name" text NOT NULL,
	"title" text NOT NULL,
	"living_plan_window" jsonb,
	"details" jsonb DEFAULT '{}' NOT NULL,
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10),
	"target_region" varchar(2),
	"target_date" date,
	"timezone" text,
	"exam_blueprint_id" uuid,
	"source_plan_id" uuid,
	"source_course_id" uuid,
	"primary_course_id" uuid,
	"opening_skill" jsonb,
	"opening_lesson_id" uuid,
	"opening_started_at" timestamp(3),
	"questions_later_at" timestamp(3),
	"curriculum_questions" text[] DEFAULT '{}'::text[],
	"plan_revealed_at" timestamp(3),
	"product_id" uuid,
	"product_release_id" uuid,
	"product_checked_at" timestamp(3),
	"replaces_goal_id" uuid,
	"onboarding_draft_id" uuid,
	"onboarding_place" smallint,
	"organization_id" uuid,
	"brand_problem_id" uuid,
	"brand_opening_id" uuid,
	"generation_run_id" text,
	"research_run_id" text,
	"research_upload_reason" "ResearchUploadReason",
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_change_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"change_id" uuid NOT NULL,
	"plan" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_changes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"plan_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" "PlanChangeStatus" DEFAULT 'applied'::"PlanChangeStatus" NOT NULL,
	"reason" text NOT NULL,
	"payload" jsonb DEFAULT '{}' NOT NULL,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"plan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"stage" smallint,
	"kind" "PlanItemKind" NOT NULL,
	"status" "PlanItemStatus" DEFAULT 'todo'::"PlanItemStatus" NOT NULL,
	"lesson_id" uuid,
	"chapter_id" uuid,
	"skill_id" uuid,
	"lessons" smallint,
	"minutes" double precision,
	"facts" jsonb,
	"title_snapshot" text NOT NULL,
	"completed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"goal_id" uuid NOT NULL,
	"graph" jsonb DEFAULT '{}' NOT NULL,
	"settings" jsonb DEFAULT '{}' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"input_version" integer DEFAULT 0 NOT NULL,
	"source_skill_ids" uuid[] DEFAULT '{}'::uuid[],
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"connections_checked_at" timestamp(3),
	"build_failed_at" timestamp(3),
	"placement_prepared_at" timestamp(3),
	"lessons_asked_at" timestamp(3),
	"notice_wait_until" timestamp(3),
	"notice_wait_ended_at" timestamp(3),
	"inputs_key" text,
	"last_stage" smallint DEFAULT 0 NOT NULL,
	"setup_tasks" "PlanSetupTask"[] DEFAULT '{}'::"PlanSetupTask"[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill_outline_asks" (
	"goal_id" uuid,
	"skill_id" uuid,
	"asked_at" timestamp(3) NOT NULL,
	CONSTRAINT "skill_outline_asks_pkey" PRIMARY KEY("goal_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "conversation_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"chapter_id" uuid NOT NULL,
	"level" varchar(3) NOT NULL,
	"target_region" varchar(2) DEFAULT '' NOT NULL,
	"content" jsonb NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "language_conversations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"chapter_id" uuid,
	"study_block_id" uuid,
	"section_id" uuid,
	"kind" "LanguageConversationKind" NOT NULL,
	"status" "LanguageConversationStatus" DEFAULT 'ready'::"LanguageConversationStatus" NOT NULL,
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10) NOT NULL,
	"target_region" varchar(2),
	"level" varchar(3) NOT NULL,
	"minutes" smallint NOT NULL,
	"scenario" jsonb NOT NULL,
	"title_snapshot" text NOT NULL,
	"live_model" text,
	"objectives_met" text[] DEFAULT '{}'::text[],
	"checked_turns" smallint DEFAULT 0 NOT NULL,
	"checked_connection_id" uuid,
	"objective_checks" smallint DEFAULT 0 NOT NULL,
	"spoke" boolean DEFAULT false NOT NULL,
	"unit_evidence" boolean DEFAULT false NOT NULL,
	"spoken_seconds" integer DEFAULT 0 NOT NULL,
	"feedback" jsonb,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"started_at" timestamp(3),
	"review_run_id" text,
	"memory_fact_id" uuid,
	"ended_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "language_level_tests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10) NOT NULL,
	"content" jsonb NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"checked_at" timestamp(3),
	"audio_owed_at" timestamp(3),
	"audio_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "language_skill_levels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"skill" "LanguageSkill" NOT NULL,
	"score" double precision NOT NULL,
	"start_score" double precision NOT NULL,
	"window_correct" integer DEFAULT 0 NOT NULL,
	"window_total" integer DEFAULT 0 NOT NULL,
	"living_plan_window" jsonb,
	"window_ceiling" double precision,
	"raised_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_call_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"situation" text NOT NULL,
	"level" varchar(3) NOT NULL,
	"target_region" varchar(2),
	"content" jsonb,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_words" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"word_id" uuid NOT NULL,
	"text" text NOT NULL,
	"learned_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mistake_patterns" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"kind" "MistakePatternKind" NOT NULL,
	"title" text NOT NULL,
	"content" jsonb NOT NULL,
	"mistake_ids" text[] DEFAULT '{}'::text[],
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pronunciation_reviews" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"word_id" uuid NOT NULL,
	"sentence_id" uuid,
	"language" varchar(10) NOT NULL,
	"user_language" varchar(10) NOT NULL,
	"stage" smallint DEFAULT 0 NOT NULL,
	"due_at" timestamp(3),
	"last_reviewed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spoken_takes" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"surface" "SpokenTakeSurface" NOT NULL,
	"question_id" uuid NOT NULL,
	"lesson_id" uuid,
	"practice_block_id" uuid,
	"round_id" uuid,
	"context" jsonb NOT NULL,
	"audio_sha256" char(64) NOT NULL,
	"media_type" varchar(64) NOT NULL,
	"language" varchar(10) NOT NULL,
	"user_language" varchar(10) NOT NULL,
	"target_text" text NOT NULL,
	"focus_word" text,
	"transcript" text NOT NULL,
	"words" jsonb NOT NULL,
	"disputed_at" timestamp(3),
	"shared_at" timestamp(3),
	"recording_path" text,
	"recording_url" text,
	"label" "SpokenTakeLabel",
	"flagged_words" text[] DEFAULT '{}'::text[],
	"unscored_words" text[] DEFAULT '{}'::text[],
	"labeled_at" timestamp(3),
	"labeled_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "word_meaning_reviews" (
	"user_id" uuid,
	"word_id" uuid,
	"user_language" varchar(10),
	"meaning" text,
	"stage" smallint NOT NULL,
	"due_on" date NOT NULL,
	"last_reviewed_at" timestamp(3) NOT NULL,
	CONSTRAINT "word_meaning_reviews_pkey" PRIMARY KEY("user_id","word_id","user_language","meaning")
);
--> statement-breakpoint
CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"step_id" uuid,
	"item_id" uuid,
	"skill_id" uuid,
	"study_session_id" uuid,
	"mock_exam_id" uuid,
	"focus_test_id" uuid,
	"answer" jsonb NOT NULL,
	"target_language" varchar(10),
	"is_correct" boolean NOT NULL,
	"from_lesson" boolean NOT NULL,
	"evidence" "AttemptEvidence",
	"cause" "MistakeCause",
	"is_placement" boolean DEFAULT false NOT NULL,
	"score" double precision,
	"duration_ms" integer NOT NULL,
	"answered_at" timestamp(3) DEFAULT now() NOT NULL,
	"local_date" date NOT NULL,
	"hour" smallint NOT NULL,
	"weekday" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_skills" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"state" "MasteryState" DEFAULT 'new'::"MasteryState" NOT NULL,
	"stability" double precision DEFAULT 0 NOT NULL,
	"difficulty" double precision DEFAULT 0 NOT NULL,
	"due" timestamp(3),
	"last_reviewed_at" timestamp(3),
	"helped_at" timestamp(3),
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"recall_days" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mistake_practice_rounds" (
	"id" uuid,
	"user_id" uuid,
	"scope" text NOT NULL,
	"local_date" date NOT NULL,
	"mistake_ids" uuid[],
	"seen_lesson_ids" uuid[] DEFAULT '{}'::uuid[],
	"steps" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"ended_at" timestamp(3),
	CONSTRAINT "mistake_practice_rounds_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "mistakes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"skill_id" uuid,
	"item_id" uuid,
	"step_id" uuid,
	"attempt_id" uuid,
	"cause" "MistakeCause",
	"status" "MistakeStatus" DEFAULT 'open'::"MistakeStatus" NOT NULL,
	"fixed_at" timestamp(3),
	"missed_at" timestamp(3) DEFAULT now() NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"conversation_id" uuid
);
--> statement-breakpoint
CREATE TABLE "test_outs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"chapter_id" uuid,
	"level" "CefrLevel",
	"questions" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"finished_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "test_out_claims" (
	"key" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_sayings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"text" text NOT NULL,
	"source" "SayingSource" NOT NULL,
	"source_ref" text,
	"removed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_quality_decisions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid NOT NULL,
	"phase" "LessonQualityPhase" NOT NULL,
	"outcome" "LessonQualityOutcome" NOT NULL,
	"writer_run_id" text NOT NULL,
	"reviewer_run_id" text,
	"blocking" jsonb NOT NULL,
	"minor" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_question_threads" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "TutorThreadKind" DEFAULT 'lesson'::"TutorThreadKind" NOT NULL,
	"library_lesson_id" uuid,
	"chapter_id" uuid,
	"goal_id" uuid,
	"subject_goal_id" uuid,
	"subject_key" text,
	"item_id" uuid,
	"mock_exam_id" uuid,
	"language_conversation_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_questions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"thread_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"request_fingerprint" text NOT NULL,
	"library_step_id" uuid,
	"step_number" integer,
	"context_kind" "LessonQuestionContextKind" NOT NULL,
	"context_snapshot" jsonb NOT NULL,
	"question" text NOT NULL,
	"suggestion" "LessonScreenSuggestion",
	"answer" text,
	"status" "LessonQuestionStatus" DEFAULT 'pending'::"LessonQuestionStatus" NOT NULL,
	"generation_revision" integer DEFAULT 0 NOT NULL,
	"requested_model" text,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"provider" text,
	"finish_reason" text,
	"shared_answer_id" uuid,
	"plan_change_id" uuid,
	"tool_offer" jsonb,
	"goal_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_changes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"question_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"text" text NOT NULL,
	"form" text NOT NULL,
	"figure_id" uuid,
	"status" "TeachingChangeStatus" DEFAULT 'proposed'::"TeachingChangeStatus" NOT NULL,
	"saying_id" uuid,
	"decided_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_figures" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"step_id" uuid NOT NULL,
	"form" text NOT NULL,
	"status" "TutorFigureStatus" DEFAULT 'drawing'::"TutorFigureStatus" NOT NULL,
	"content" jsonb,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_question_activity" (
	"question_id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"conversation_id" uuid,
	"asked_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_shared_answers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"step_id" uuid NOT NULL,
	"suggestion" "LessonScreenSuggestion" NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapter_lessons" (
	"chapter_id" uuid,
	"lesson_id" uuid,
	"position" integer NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "chapter_lessons_pkey" PRIMARY KEY("chapter_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "chapter_mind_maps" (
	"redraw_owed_at" timestamp(3),
	"redraw_attempts" smallint DEFAULT 0 NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"chapter_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"run_id" text,
	"structure" jsonb,
	"image_url" text,
	"image_width" integer,
	"image_height" integer,
	"thumbnail_url" text,
	"image_checked_at" timestamp(3),
	"model" text,
	"image_model" text,
	"prompt_version" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapter_skills" (
	"chapter_id" uuid,
	"skill_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "chapter_skills_pkey" PRIMARY KEY("chapter_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "chapter_sources" (
	"chapter_id" uuid,
	"source_id" uuid,
	"position" integer NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "chapter_sources_pkey" PRIMARY KEY("chapter_id","source_id")
);
--> statement-breakpoint
CREATE TABLE "library_chapters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10),
	"identity_key" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"description" text NOT NULL,
	"objectives" text[] DEFAULT '{}'::text[],
	"level" "CourseLevel" NOT NULL,
	"home_course_id" uuid,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"organization_id" uuid,
	"outline_status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"outline_run_id" text,
	"tools" jsonb DEFAULT '[]' NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_language_demand" (
	"language" text PRIMARY KEY,
	"lessons" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_chapters" (
	"course_id" uuid,
	"chapter_id" uuid,
	"level" "CourseLevel" NOT NULL,
	"position" integer NOT NULL,
	"area" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "course_chapters_pkey" PRIMARY KEY("course_id","chapter_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_activity_drafts" (
	"lesson_id" uuid,
	"base" text,
	"draft" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_activity_drafts_pkey" PRIMARY KEY("lesson_id","base")
);
--> statement-breakpoint
CREATE TABLE "lesson_icons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text NOT NULL,
	"tags" text[],
	"description" text NOT NULL,
	"status" "GenerationStatus" NOT NULL,
	"run_id" text NOT NULL,
	"url" text,
	"small_url" text,
	"style_version" smallint NOT NULL,
	"model" text,
	"prompt_version" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_lesson_sources" (
	"lesson_id" uuid,
	"source_id" uuid,
	"articles" text[],
	"search_terms" text[] DEFAULT '{}'::text[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "library_lesson_sources_pkey" PRIMARY KEY("lesson_id","source_id")
);
--> statement-breakpoint
CREATE TABLE "library_lessons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10),
	"identity_key" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"description" text NOT NULL,
	"can_do" text,
	"level" "CourseLevel" NOT NULL,
	"estimated_minutes" smallint NOT NULL,
	"home_chapter_id" uuid,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"organization_id" uuid,
	"spec" jsonb,
	"spec_status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"spec_run_id" text,
	"content_status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"content_run_id" text,
	"held_back_drafts" jsonb DEFAULT '[]' NOT NULL,
	"set_aside_at" timestamp(3),
	"sentence_orders_attempts" smallint DEFAULT 0 NOT NULL,
	"summary" jsonb,
	"staged_summary" jsonb,
	"related_questions" text[] DEFAULT '{}'::text[],
	"go_further_course_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "MediaKind" NOT NULL,
	"url" text NOT NULL,
	"mime_type" text,
	"reuse_key" text NOT NULL,
	"language" varchar(10),
	"prompt" text,
	"scene" jsonb,
	"palette" text,
	"style_version" integer,
	"width" integer,
	"height" integer,
	"duration_ms" integer,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"organization_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"alt" text,
	"check_owed_at" timestamp(3),
	"check_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "step_example_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"step_id" uuid NOT NULL,
	"text" text,
	"context_key" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_step_option_pictures" (
	"step_id" uuid,
	"option_id" text,
	"media_asset_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "library_step_option_pictures_pkey" PRIMARY KEY("step_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "library_step_sources" (
	"step_id" uuid,
	"source_id" uuid,
	"content_hash" text,
	CONSTRAINT "library_step_sources_pkey" PRIMARY KEY("step_id","source_id")
);
--> statement-breakpoint
CREATE TABLE "library_steps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"origin_id" uuid,
	"version" smallint DEFAULT 1 NOT NULL,
	"retired_at" timestamp(3),
	"staged" boolean DEFAULT false NOT NULL,
	"staged_item" jsonb,
	"kind" "LibraryStepKind" NOT NULL,
	"contract_version" smallint DEFAULT 1 NOT NULL,
	"content" jsonb NOT NULL,
	"skill_id" uuid,
	"item_id" uuid,
	"word_id" uuid,
	"sentence_id" uuid,
	"media_asset_id" uuid,
	"picture_available_at" timestamp(3),
	"picture_removed_at" timestamp(3),
	"picture_redraws" smallint DEFAULT 0 NOT NULL,
	"clips_owed_at" timestamp(3),
	"clip_failures" smallint DEFAULT 0 NOT NULL,
	"source_id" uuid,
	"source_page" smallint,
	"marks" jsonb,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_call_connections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid,
	"conversation_id" uuid NOT NULL,
	"state" "LiveCallState" DEFAULT 'reserved'::"LiveCallState" NOT NULL,
	"held_seconds" integer NOT NULL,
	"continues_call" boolean DEFAULT false NOT NULL,
	"cost_micros" integer NOT NULL,
	"deadline_at" timestamp(3) NOT NULL,
	"live_model" text,
	"provider_session_id" text,
	"started_at" timestamp(3),
	"last_active_at" timestamp(3),
	"ended_at" timestamp(3),
	"end_reason" "LiveCallEndReason",
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memory_facts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"category" "MemoryCategory" NOT NULL,
	"statement" text NOT NULL,
	"origin" "MemoryOrigin" NOT NULL,
	"status" "MemoryFactStatus" DEFAULT 'active'::"MemoryFactStatus" NOT NULL,
	"superseded_by_id" uuid,
	"confidence" double precision,
	"sensitive" boolean DEFAULT false NOT NULL,
	"profile_answer" jsonb,
	"source_ref" jsonb,
	"expires_at" timestamp(3),
	"last_used_at" timestamp(3),
	"deleted_at" timestamp(3),
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "MilestoneKind" NOT NULL,
	"key" text NOT NULL,
	"earned_at" timestamp(3) DEFAULT now() NOT NULL,
	"shown_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "learner_mind_maps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"client_key" text NOT NULL,
	"input_hash" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"words" text,
	"source_ids" uuid[] DEFAULT '{}'::uuid[],
	"status" "LearnerMindMapStatus" DEFAULT 'reading'::"LearnerMindMapStatus" NOT NULL,
	"origin" "LearnerMindMapOrigin" DEFAULT 'made'::"LearnerMindMapOrigin" NOT NULL,
	"run_id" text,
	"title" text,
	"near_map_ids" uuid[] DEFAULT '{}'::uuid[],
	"mind_map_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mind_maps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"identity_key" text NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"scope" text NOT NULL,
	"visibility" "LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"slug" text,
	"listable" boolean DEFAULT false NOT NULL,
	"listed_at" timestamp(3),
	"share_code" text,
	"chapter_id" uuid,
	"status" "GenerationStatus" DEFAULT 'pending'::"GenerationStatus" NOT NULL,
	"run_id" text,
	"structure" jsonb,
	"image_url" text,
	"image_width" integer,
	"image_height" integer,
	"thumbnail_url" text,
	"image_checked_at" timestamp(3),
	"model" text,
	"image_model" text,
	"prompt_version" text,
	"generated_at" timestamp(3),
	"redraw_owed_at" timestamp(3),
	"redraw_attempts" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "newsletter_subscribers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"email" text NOT NULL,
	"user_id" uuid,
	"locale" varchar(10) NOT NULL,
	"source" "NewsletterSource" NOT NULL,
	"subscribed_at" timestamp(3) DEFAULT now() NOT NULL,
	"unsubscribed_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "device_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"device_code" text NOT NULL,
	"user_code" text NOT NULL,
	"user_id" text,
	"expires_at" timestamp(3) NOT NULL,
	"status" text NOT NULL,
	"last_polled_at" timestamp(3),
	"polling_interval" integer,
	"client_id" text,
	"scope" text,
	"oauth_client_id" text,
	"resources" text[]
);
--> statement-breakpoint
CREATE TABLE "oauth_access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"token" text NOT NULL,
	"client_id" text NOT NULL,
	"session_id" uuid,
	"user_id" uuid,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"refresh_id" uuid,
	"expires_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"revoked" timestamp(3),
	"confirmation" text,
	"scopes" text[]
);
--> statement-breakpoint
CREATE TABLE "oauth_client_assertions" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_client_resources" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"client_id" text NOT NULL,
	"resource_id" text NOT NULL,
	"metadata" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_clients" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"client_id" text NOT NULL,
	"client_secret" text,
	"client_discovery_id" text,
	"disabled" boolean DEFAULT false,
	"skip_consent" boolean,
	"enable_end_session" boolean,
	"subject_type" text,
	"scopes" text[],
	"client_credentials_scopes" text[] DEFAULT '{}'::text[],
	"user_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"name" text,
	"uri" text,
	"icon" text,
	"contacts" text[],
	"tos" text,
	"policy" text,
	"software_id" text,
	"software_version" text,
	"software_statement" text,
	"redirect_uris" text[],
	"post_logout_redirect_uris" text[],
	"backchannel_logout_uri" text,
	"backchannel_logout_session_required" boolean,
	"token_endpoint_auth_method" text,
	"application_type" text,
	"jwks" text,
	"jwks_uri" text,
	"grant_types" text[],
	"response_types" text[],
	"require_pkce" boolean,
	"dpop_bound_access_tokens" boolean DEFAULT false,
	"reference_id" text,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "oauth_consents" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"client_id" text NOT NULL,
	"user_id" uuid,
	"reference_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"scopes" text[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"token" text NOT NULL,
	"client_id" text NOT NULL,
	"session_id" uuid,
	"user_id" uuid NOT NULL,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"expires_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"revoked" timestamp(3),
	"rotated_at" timestamp(3),
	"rotation_replay_response" text,
	"rotation_replay_expires_at" timestamp(3),
	"auth_time" timestamp(3),
	"confirmation" text,
	"scopes" text[]
);
--> statement-breakpoint
CREATE TABLE "oauth_resources" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"identifier" text NOT NULL,
	"name" text NOT NULL,
	"access_token_ttl" integer,
	"refresh_token_ttl" integer,
	"signing_algorithm" text,
	"signing_key_id" text,
	"allowed_scopes" text[],
	"custom_claims" text,
	"dpop_bound_access_tokens_required" boolean DEFAULT false,
	"disabled" boolean DEFAULT false,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) NOT NULL,
	"policy_version" integer DEFAULT 1,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "goal_understandings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"normalized_prompt" text NOT NULL,
	"result" jsonb NOT NULL,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instrument_waitlist_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"instrument" text NOT NULL,
	"normalized_instrument" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_drafts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"prompt" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"reader_language" varchar(10),
	"time_zone" text NOT NULL,
	"status" "OnboardingDraftStatus" DEFAULT 'understanding'::"OnboardingDraftStatus" NOT NULL,
	"understanding" jsonb,
	"run_id" text,
	"source_ids" uuid[] DEFAULT '{}'::uuid[],
	"material_intent" "MaterialIntent",
	"clarifications" jsonb DEFAULT '[]' NOT NULL,
	"organization_id" uuid,
	"brand_problem_id" uuid,
	"brand_hold_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_missions" (
	"user_id" uuid PRIMARY KEY,
	"done" text[] DEFAULT '{}'::text[],
	"skipped" text[] DEFAULT '{}'::text[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"resolved_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "product_releases" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"product_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"version" text,
	"released_at" date,
	"released_month_only" boolean DEFAULT false NOT NULL,
	"page_searched_at" timestamp(3),
	"support_ends_at" date,
	"source_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[],
	"website" text NOT NULL,
	"website_source_id" uuid,
	"website_document_id" uuid,
	"docs_source_id" uuid,
	"description" text NOT NULL,
	"customers_know" text,
	"image_url" text,
	"releases_source_id" uuid,
	"releases_hash" text,
	"unreadable_releases_hash" text,
	"archived_at" timestamp(3),
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_conditions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"condition" "LearnerConditionKind" NOT NULL,
	"note" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_answers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"question" "ProfileQuestion" NOT NULL,
	"version" integer NOT NULL,
	"outcome" "ProfileAnswerOutcome" NOT NULL,
	"origin" "MemoryOrigin" DEFAULT 'said'::"MemoryOrigin" NOT NULL,
	"answered_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_progress" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"day_of_week" smallint NOT NULL,
	"correct_answers" integer DEFAULT 0 NOT NULL,
	"incorrect_answers" integer DEFAULT 0 NOT NULL,
	"lessons_completed" integer DEFAULT 0 NOT NULL,
	"brain_power_earned" integer DEFAULT 0 NOT NULL,
	"time_spent_seconds" integer DEFAULT 0 NOT NULL,
	"energy_at_end" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_progress" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"current_energy" double precision DEFAULT 0 NOT NULL,
	"total_brain_power" bigint DEFAULT 0 NOT NULL,
	"last_active_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_lessons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"title" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_mind_maps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "SavedMindMapKind" NOT NULL,
	"target_id" uuid NOT NULL,
	"title" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "answer_explanations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"item_id" uuid,
	"step_id" uuid,
	"language" varchar(10) NOT NULL,
	"normalized_answer" text NOT NULL,
	"explanation" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_sets" (
	"mock_only" boolean DEFAULT false NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"kind" "ItemSetKind" NOT NULL,
	"content" jsonb NOT NULL,
	"exam_blueprint_id" uuid,
	"media_asset_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"mock_only" boolean DEFAULT false NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"skill_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"format" "ItemFormat" NOT NULL,
	"field" text,
	"content" jsonb NOT NULL,
	"difficulty" double precision,
	"discrimination" double precision,
	"exam_blueprint_id" uuid,
	"source_id" uuid,
	"source_hash" text,
	"source_citation" text,
	"media_asset_id" uuid,
	"set_id" uuid,
	"set_position" integer,
	"organization_id" uuid,
	"team_only" boolean DEFAULT false NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"origin_id" uuid,
	"retired_at" timestamp(3),
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_skills" (
	"lesson_id" uuid,
	"skill_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_skills_pkey" PRIMARY KEY("lesson_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "skill_prerequisites" (
	"skill_id" uuid,
	"prerequisite_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "skill_prerequisites_pkey" PRIMARY KEY("skill_id","prerequisite_id")
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"audience" "ContentAudience",
	"country" varchar(2),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"target_language" varchar(10),
	"identity_key" text NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"description" text NOT NULL,
	"example" text,
	"level" "CourseLevel",
	"cefr_level" "CefrLevel",
	"main_mode" "SkillMainMode",
	"cefr_attempts" smallint DEFAULT 0 NOT NULL,
	"cefr_run_id" text,
	"cefr_claimed_at" timestamp(3),
	"is_quantitative" boolean,
	"merged_into_id" uuid,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"organization_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_review_flags" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"notice_id" uuid NOT NULL,
	"lesson_id" uuid,
	"item_id" uuid,
	"status" "ContentReviewStatus" DEFAULT 'open'::"ContentReviewStatus" NOT NULL,
	"resolved_at" timestamp(3),
	"rewrite_failed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "content_review_flags_one_target_check" CHECK (((lesson_id IS NULL) <> (item_id IS NULL)))
);
--> statement-breakpoint
CREATE TABLE "exam_blueprint_words" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"exam_blueprint_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"words" jsonb DEFAULT '{}' NOT NULL,
	"registered" boolean DEFAULT true NOT NULL,
	"wording_due" boolean DEFAULT false NOT NULL,
	"wording_failed_at" timestamp(3),
	"wording_input" text,
	"wording_owner" uuid,
	"worded_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_blueprints" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"identity_key" text NOT NULL,
	"name" text NOT NULL,
	"country" varchar(2) NOT NULL,
	"board" text,
	"role" text,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"structure" jsonb NOT NULL,
	"edition" jsonb,
	"topic_frequency" jsonb,
	"source_id" uuid,
	"valid_until" timestamp(3),
	"next_check_at" timestamp(3),
	"registration_ends_at" timestamp(3),
	"exam_date" timestamp(3),
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_course_weights" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"exam_blueprint_id" uuid NOT NULL,
	"target_key" text NOT NULL,
	"year" smallint NOT NULL,
	"status" "CourseWeightsStatus" NOT NULL,
	"subjects" jsonb DEFAULT '[]' NOT NULL,
	"edition" text,
	"source_url" text,
	"source_title" text,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "localized_exam_skill_graphs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"exam_blueprint_id" uuid NOT NULL,
	"language" varchar(10) NOT NULL,
	"graph" jsonb NOT NULL,
	"primary_course_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_sources" (
	"goal_id" uuid,
	"source_id" uuid,
	"origin" "LearnerSourceOrigin" NOT NULL,
	"answered_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "goal_sources_pkey" PRIMARY KEY("goal_id","source_id")
);
--> statement-breakpoint
CREATE TABLE "language_skill_graphs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"prompt_key" text NOT NULL,
	"graph" jsonb NOT NULL,
	"primary_course_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_sources" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"origin" "LearnerSourceOrigin" NOT NULL,
	"organization_ids" uuid[] DEFAULT '{}'::uuid[],
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_change_notices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"source_id" uuid NOT NULL,
	"exam_blueprint_id" uuid,
	"language" varchar(10) NOT NULL,
	"message" text NOT NULL,
	"fields" text[],
	"previous_hash" text NOT NULL,
	"content_hash" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_lookups" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "SourceLookupKind" NOT NULL,
	"issuer" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"name" text NOT NULL,
	"source_id" uuid,
	"search_plan" jsonb,
	"checked_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_redirects" (
	"from_id" uuid PRIMARY KEY,
	"to_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_uploads" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"identity_key" text NOT NULL,
	"kind" "SourceKind" NOT NULL,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL,
	"owner_id" uuid,
	"organization_id" uuid,
	"url" text,
	"title" text NOT NULL,
	"publisher" text,
	"mime_type" text,
	"blob_url" text,
	"content_hash" text NOT NULL,
	"fetched_at" timestamp(3) NOT NULL,
	"valid_until" timestamp(3),
	"next_check_at" timestamp(3),
	"extracted_text" text,
	"has_readable_text" boolean GENERATED ALWAYS AS (COALESCE((regexp_replace((extracted_text COLLATE pg_unicode_fast), '\[illegible\]'::text, ''::text, 'gi'::text) ~ '[[:alnum:]]'::text), false)) STORED NOT NULL,
	"read_state" "SourceReadState",
	"structure" jsonb,
	"reuse_policy" jsonb,
	"unnoticed_changes" text,
	"unnoticed_from_hash" text,
	"unnoticed_changed_at" timestamp(3),
	"unnoticed_revision" integer DEFAULT 0 NOT NULL,
	"read_version" integer DEFAULT 0 NOT NULL,
	"notice_failures" integer DEFAULT 0 NOT NULL,
	"replaced_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "target_cutoffs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"exam_blueprint_id" uuid NOT NULL,
	"target_key" text NOT NULL,
	"year" smallint NOT NULL,
	"status" "TargetCutoffStatus" NOT NULL,
	"score" double precision,
	"max_score" double precision,
	"edition" text,
	"quota" text,
	"source_url" text,
	"source_title" text,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_job_items" (
	"job_id" uuid,
	"target_id" uuid,
	"position" integer NOT NULL,
	"status" "StaffJobItemStatus" DEFAULT 'queued'::"StaffJobItemStatus" NOT NULL,
	"lane" integer,
	"reason" text,
	"source" text,
	"cost_usd" double precision,
	CONSTRAINT "staff_job_items_pkey" PRIMARY KEY("job_id","target_id")
);
--> statement-breakpoint
CREATE TABLE "staff_jobs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"proposer_id" uuid NOT NULL,
	"key" text NOT NULL,
	"ended_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "LearningEventKind" NOT NULL,
	"lesson_kind" text,
	"goal_id" uuid,
	"started_at" timestamp(3) NOT NULL,
	"ended_at" timestamp(3),
	"local_date" date NOT NULL,
	"hour" smallint NOT NULL,
	"weekday" smallint NOT NULL,
	"correct_answers" integer DEFAULT 0 NOT NULL,
	"incorrect_answers" integer DEFAULT 0 NOT NULL,
	"seconds" integer DEFAULT 0 NOT NULL,
	"brain_power" integer DEFAULT 0 NOT NULL,
	"energy_delta" double precision DEFAULT 0 NOT NULL,
	"content_ids" jsonb DEFAULT '{}' NOT NULL,
	"place" jsonb,
	"title_snapshot" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_reminders" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"time" varchar(5) NOT NULL,
	"locale" varchar(10) NOT NULL,
	"email_on" boolean DEFAULT false NOT NULL,
	"push_on" boolean DEFAULT false NOT NULL,
	"push_token" text,
	"push_platform" "PushPlatform",
	"push_label" text,
	"push_session_id" uuid,
	"offered_at" timestamp(3),
	"enabled_at" timestamp(3),
	"processed_on" date,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_session_blocks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"session_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"kind" "StudyBlockKind" NOT NULL,
	"status" "StudyBlockStatus" DEFAULT 'active'::"StudyBlockStatus" NOT NULL,
	"lesson_id" uuid,
	"payload" jsonb DEFAULT '{}' NOT NULL,
	"can_do" text,
	"estimated_minutes" smallint,
	"brain_power" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp(3),
	"completed_at" timestamp(3),
	"finished_on" date,
	"mistakes_plan_id" uuid,
	"mistakes_stage" smallint,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid,
	"local_date" date NOT NULL,
	"missions" jsonb DEFAULT '{}' NOT NULL,
	"review_claimed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guest_spend_days" (
	"day" date PRIMARY KEY,
	"spent_micros" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_grades" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"result" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_records" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"kind" "UsageKind" NOT NULL,
	"target_id" uuid NOT NULL,
	"generated" boolean DEFAULT false NOT NULL,
	"counted_at" timestamp(3),
	"released_at" timestamp(3),
	"expires_at" timestamp(3),
	"signings" integer,
	"tutor_revision" integer,
	"cost_micros" integer DEFAULT 0 NOT NULL,
	"guest_spend_micros" integer,
	"sponsor_organization_id" uuid,
	"seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "writing_prompt_spend" (
	"run_id" text PRIMARY KEY,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_languages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"language" text NOT NULL,
	"reading_script" "ReadingScript" NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_learning_profiles" (
	"home_country" varchar(2),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"user_id" uuid NOT NULL,
	"address_form" "AddressForm",
	"buddy_kind" "BuddyKind",
	"buddy_name" text,
	"buddy_glasses" "BuddyGlasses" DEFAULT 'round'::"BuddyGlasses" NOT NULL,
	"active_goal_id" uuid,
	"memory_enabled" boolean DEFAULT true NOT NULL,
	"suggested_tools" text[] DEFAULT '{}'::text[],
	"start_source_ids" uuid[] DEFAULT '{}'::uuid[],
	"start_revision" uuid,
	"sounds_enabled" boolean DEFAULT true NOT NULL,
	"left_handed" boolean DEFAULT false NOT NULL,
	"share_usage_data" boolean,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_sentences" (
	"lesson_id" uuid,
	"sentence_id" uuid,
	"position" smallint NOT NULL,
	"translation" text NOT NULL,
	"other_sentence_orders" text[] DEFAULT '{}'::text[],
	"other_translation_orders" text[] DEFAULT '{}'::text[],
	"orders_owed_at" timestamp(3) DEFAULT now(),
	"explanation" text NOT NULL,
	"distractors" text[] DEFAULT '{}'::text[],
	"translation_distractors" text[] DEFAULT '{}'::text[],
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_sentences_pkey" PRIMARY KEY("lesson_id","sentence_id")
);
--> statement-breakpoint
CREATE TABLE "lesson_words" (
	"lesson_id" uuid,
	"word_id" uuid,
	"position" smallint NOT NULL,
	"translation" text NOT NULL,
	"distractors" text[] DEFAULT '{}'::text[],
	"note" text,
	"pronunciation" text,
	"pronunciation_tip" text,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_words_pkey" PRIMARY KEY("lesson_id","word_id")
);
--> statement-breakpoint
CREATE TABLE "sentences" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"target_language" varchar(10) NOT NULL,
	"sentence" text NOT NULL,
	"romanization" text,
	"audio_url" text,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"audio_model" text,
	"audio_prompt_version" text,
	"audio_run_id" text,
	"audio_generated_at" timestamp(3),
	"audio_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "word_pronunciations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"word_id" uuid NOT NULL,
	"user_language" varchar(10) NOT NULL,
	"pronunciation" text NOT NULL,
	"tip" text,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "words" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"target_language" varchar(10) NOT NULL,
	"word" text NOT NULL,
	"reading_key" text DEFAULT '' NOT NULL,
	"reading_language" varchar(10),
	"meaning" text,
	"romanization" text,
	"audio_url" text,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"audio_model" text,
	"audio_prompt_version" text,
	"audio_run_id" text,
	"audio_generated_at" timestamp(3),
	"audio_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "access_records_created_at_idx" ON "access_records" ("created_at");--> statement-breakpoint
CREATE INDEX "account_deletions_analytics_removed_at_deleted_at_idx" ON "account_deletions" ("analytics_removed_at","deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_provider_id_account_id_key" ON "accounts" ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" ("user_id");--> statement-breakpoint
CREATE INDEX "invitations_email_idx" ON "invitations" ("email");--> statement-breakpoint
CREATE INDEX "invitations_organization_id_idx" ON "invitations" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "members_organization_id_user_id_key" ON "members" ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "members_user_id_idx" ON "members" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_domain_key" ON "organizations" ("domain");--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations" ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "passkeys_credential_id_key" ON "passkeys" ("credential_id");--> statement-breakpoint
CREATE INDEX "passkeys_user_id_idx" ON "passkeys" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rate_limits_key_key" ON "rate_limits" ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "restore_keys_session_id_key" ON "restore_keys" ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions" ("token");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_provider_provider_subscription_id_key" ON "subscriptions" ("provider","provider_subscription_id");--> statement-breakpoint
CREATE INDEX "subscriptions_reference_id_idx" ON "subscriptions" ("reference_id");--> statement-breakpoint
CREATE INDEX "subscriptions_status_idx" ON "subscriptions" ("status");--> statement-breakpoint
CREATE INDEX "subscriptions_user_id_idx" ON "subscriptions" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_key" ON "users" ("email");--> statement-breakpoint
CREATE INDEX "users_is_anonymous_created_at_idx" ON "users" ("is_anonymous","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_key" ON "users" ("username");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" ("identifier");--> statement-breakpoint
CREATE INDEX "ai_calls_created_at_idx" ON "ai_calls" ("created_at");--> statement-breakpoint
CREATE INDEX "ai_calls_goal_id_idx" ON "ai_calls" ("goal_id");--> statement-breakpoint
CREATE INDEX "ai_calls_payer_organization_id_created_at_idx" ON "ai_calls" ("payer_organization_id","created_at") WHERE (payer_organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "ai_calls_run_id_idx" ON "ai_calls" ("run_id");--> statement-breakpoint
CREATE INDEX "ai_calls_task_created_at_idx" ON "ai_calls" ("task","created_at");--> statement-breakpoint
CREATE INDEX "ai_calls_user_id_created_at_idx" ON "ai_calls" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "anonymous_exam_results_exam_blueprint_id_reported_on_idx" ON "anonymous_exam_results" ("exam_blueprint_id","reported_on");--> statement-breakpoint
CREATE INDEX "anonymous_first_answers_item_id_idx" ON "anonymous_first_answers" ("item_id");--> statement-breakpoint
CREATE INDEX "anonymous_level_tests_language_target_language_bank_run_id_idx" ON "anonymous_level_tests" ("language","target_language","bank_run_id");--> statement-breakpoint
CREATE INDEX "anonymous_mock_answers_exam_blueprint_id_finished_on_idx" ON "anonymous_mock_answers" ("exam_blueprint_id","finished_on");--> statement-breakpoint
CREATE INDEX "anonymous_mock_answers_mock_key_idx" ON "anonymous_mock_answers" ("mock_key");--> statement-breakpoint
CREATE INDEX "academy_courses_asked_id_idx" ON "academy_courses" ("asked_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academy_courses_original_id_language_key" ON "academy_courses" ("original_id","language");--> statement-breakpoint
CREATE INDEX "academy_courses_product_id_idx" ON "academy_courses" ("product_id");--> statement-breakpoint
CREATE INDEX "academy_courses_shelf_id_position_idx" ON "academy_courses" ("shelf_id","position");--> statement-breakpoint
CREATE INDEX "academy_shelves_organization_id_position_idx" ON "academy_shelves" ("organization_id","position");--> statement-breakpoint
CREATE INDEX "brand_bill_notices_sent_at_idx" ON "brand_bill_notices" ("sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_charges_organization_id_kind_source_key_key" ON "brand_charges" ("organization_id","kind","source_key");--> statement-breakpoint
CREATE INDEX "brand_charges_period_id_kind_idx" ON "brand_charges" ("period_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_claim_disputes_open_key" ON "brand_claim_disputes" ("organization_id","user_id") WHERE (settled_at IS NULL);--> statement-breakpoint
CREATE INDEX "brand_claim_disputes_organization_id_idx" ON "brand_claim_disputes" ("organization_id");--> statement-breakpoint
CREATE INDEX "brand_claim_disputes_settled_by_id_idx" ON "brand_claim_disputes" ("settled_by_id");--> statement-breakpoint
CREATE INDEX "brand_claim_disputes_user_id_idx" ON "brand_claim_disputes" ("user_id");--> statement-breakpoint
CREATE INDEX "brand_document_sources_source_id_idx" ON "brand_document_sources" ("source_id");--> statement-breakpoint
CREATE INDEX "brand_documents_next_read_at_idx" ON "brand_documents" ("next_read_at");--> statement-breakpoint
CREATE INDEX "brand_documents_organization_id_idx" ON "brand_documents" ("organization_id");--> statement-breakpoint
CREATE INDEX "brand_documents_proved_domain_idx" ON "brand_documents" ("proved_domain");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_domains_organization_id_key" ON "brand_domains" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_domains_proved_hostname_key" ON "brand_domains" ("hostname") WHERE (proved_at IS NOT NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "brand_domains_verified_hostname_key" ON "brand_domains" ("hostname") WHERE (verified_at IS NOT NULL);--> statement-breakpoint
CREATE INDEX "brand_handover_agreements_user_id_idx" ON "brand_handover_agreements" ("user_id");--> statement-breakpoint
CREATE INDEX "brand_handover_people_user_id_idx" ON "brand_handover_people" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_handovers_dispute_id_key" ON "brand_handovers" ("dispute_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_handovers_hidden_id_key" ON "brand_handovers" ("hidden_id");--> statement-breakpoint
CREATE INDEX "brand_handovers_organization_id_created_at_idx" ON "brand_handovers" ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "brand_handovers_swept_at_created_at_idx" ON "brand_handovers" ("swept_at","created_at");--> statement-breakpoint
CREATE INDEX "brand_holds_period_id_settled_at_idx" ON "brand_holds" ("period_id","settled_at");--> statement-breakpoint
CREATE INDEX "brand_holds_settled_at_created_at_idx" ON "brand_holds" ("settled_at","created_at");--> statement-breakpoint
CREATE INDEX "brand_holds_user_id_idx" ON "brand_holds" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_holds_work_key_key" ON "brand_holds" ("work_key");--> statement-breakpoint
CREATE INDEX "brand_openings_course_id_idx" ON "brand_openings" ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_openings_organization_id_slug_key" ON "brand_openings" ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "brand_openings_source_id_idx" ON "brand_openings" ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_pages_organization_id_language_key" ON "brand_pages" ("organization_id","language");--> statement-breakpoint
CREATE INDEX "brand_past_addresses_organization_id_idx" ON "brand_past_addresses" ("organization_id");--> statement-breakpoint
CREATE INDEX "brand_people_current_goal_id_idx" ON "brand_people" ("current_goal_id");--> statement-breakpoint
CREATE INDEX "brand_people_user_id_idx" ON "brand_people" ("user_id");--> statement-breakpoint
CREATE INDEX "brand_periods_organization_id_starts_at_idx" ON "brand_periods" ("organization_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_periods_subscription_id_starts_at_key" ON "brand_periods" ("subscription_id","starts_at");--> statement-breakpoint
CREATE INDEX "brand_problem_products_product_id_idx" ON "brand_problem_products" ("product_id");--> statement-breakpoint
CREATE INDEX "brand_problems_course_id_idx" ON "brand_problems" ("course_id");--> statement-breakpoint
CREATE INDEX "brand_problems_merged_into_id_idx" ON "brand_problems" ("merged_into_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_problems_organization_id_language_identity_key_key" ON "brand_problems" ("organization_id","language","identity_key");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_sites_organization_id_key" ON "brand_sites" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_sites_preview_key_key" ON "brand_sites" ("preview_key");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_code_key" ON "certificates" ("code");--> statement-breakpoint
CREATE INDEX "certificates_course_id_idx" ON "certificates" ("course_id");--> statement-breakpoint
CREATE INDEX "certificates_goal_id_idx" ON "certificates" ("goal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_user_id_kind_key_key" ON "certificates" ("user_id","kind","key");--> statement-breakpoint
CREATE UNIQUE INDEX "code_runs_user_id_request_id_key" ON "code_runs" ("user_id","request_id");--> statement-breakpoint
CREATE INDEX "code_runs_user_id_started_at_idx" ON "code_runs" ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "content_fixes_batch_id_idx" ON "content_fixes" ("batch_id");--> statement-breakpoint
CREATE INDEX "content_fixes_decider_id_idx" ON "content_fixes" ("decider_id");--> statement-breakpoint
CREATE INDEX "content_fixes_feedback_id_idx" ON "content_fixes" ("feedback_id");--> statement-breakpoint
CREATE UNIQUE INDEX "content_fixes_organization_id_request_key_key" ON "content_fixes" ("organization_id","request_key");--> statement-breakpoint
CREATE INDEX "content_fixes_organization_id_status_created_at_idx" ON "content_fixes" ("organization_id","status","created_at") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "content_fixes_proposer_id_idx" ON "content_fixes" ("proposer_id");--> statement-breakpoint
CREATE INDEX "content_fixes_reverts_id_idx" ON "content_fixes" ("reverts_id");--> statement-breakpoint
CREATE INDEX "content_fixes_status_created_at_idx" ON "content_fixes" ("status","created_at");--> statement-breakpoint
CREATE INDEX "content_fixes_unit_unit_id_idx" ON "content_fixes" ("unit","unit_id");--> statement-breakpoint
CREATE INDEX "course_categories_category_idx" ON "course_categories" ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "course_categories_course_id_category_key" ON "course_categories" ("course_id","category");--> statement-breakpoint
CREATE INDEX "courses_family_id_language_idx" ON "courses" ("family_id","language");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_instrument_language_key" ON "courses" ("instrument","language");--> statement-breakpoint
CREATE INDEX "courses_is_published_language_created_at_id_idx" ON "courses" ("is_published","language","created_at","id");--> statement-breakpoint
CREATE INDEX "courses_is_published_normalized_title_idx" ON "courses" ("is_published","normalized_title");--> statement-breakpoint
CREATE INDEX "courses_organization_id_is_published_created_at_idx" ON "courses" ("organization_id","is_published","created_at");--> statement-breakpoint
CREATE INDEX "courses_organization_id_normalized_title_idx" ON "courses" ("organization_id","normalized_title");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_organization_id_slug_key" ON "courses" ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "courses_product_id_language_idx" ON "courses" ("product_id","language");--> statement-breakpoint
CREATE INDEX "courses_product_release_id_idx" ON "courses" ("product_release_id");--> statement-breakpoint
CREATE INDEX "courses_search_idx" ON "courses" USING gin (library_search_vector((language)::text, ARRAY[title, normalized_title, description]));--> statement-breakpoint
CREATE INDEX "courses_user_id_format_idx" ON "courses" ("user_id","format");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_user_id_slug_key" ON "courses" ("user_id","slug");--> statement-breakpoint
CREATE INDEX "courses_listed_as_id_idx" ON "courses" ("listed_as_id");--> statement-breakpoint
CREATE UNIQUE INDEX "data_tables_request_key_key" ON "data_tables" ("request_key");--> statement-breakpoint
CREATE INDEX "data_tables_source_id_idx" ON "data_tables" ("source_id");--> statement-breakpoint
CREATE INDEX "library_lesson_data_tables_data_table_id_idx" ON "library_lesson_data_tables" ("data_table_id");--> statement-breakpoint
CREATE INDEX "evaluation_runs_created_at_idx" ON "evaluation_runs" ("created_at");--> statement-breakpoint
CREATE INDEX "evaluation_runs_goal_id_idx" ON "evaluation_runs" ("goal_id");--> statement-breakpoint
CREATE INDEX "evaluation_runs_task_created_at_idx" ON "evaluation_runs" ("task","created_at");--> statement-breakpoint
CREATE INDEX "evaluation_runs_user_id_idx" ON "evaluation_runs" ("user_id");--> statement-breakpoint
CREATE INDEX "exam_results_exam_blueprint_id_reported_at_idx" ON "exam_results" ("exam_blueprint_id","reported_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_results_goal_id_key" ON "exam_results" ("goal_id");--> statement-breakpoint
CREATE INDEX "exam_results_user_id_idx" ON "exam_results" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mock_exam_answers_mock_exam_id_item_id_key" ON "mock_exam_answers" ("mock_exam_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mock_exams_block_id_key" ON "mock_exams" ("block_id");--> statement-breakpoint
CREATE INDEX "mock_exams_exam_blueprint_id_idx" ON "mock_exams" ("exam_blueprint_id");--> statement-breakpoint
CREATE INDEX "mock_exams_goal_id_idx" ON "mock_exams" ("goal_id");--> statement-breakpoint
CREATE INDEX "mock_exams_user_id_goal_id_finished_at_idx" ON "mock_exams" ("user_id","goal_id","finished_at");--> statement-breakpoint
CREATE INDEX "mock_item_uses_item_id_idx" ON "mock_item_uses" ("item_id");--> statement-breakpoint
CREATE INDEX "mock_item_uses_mock_exam_id_section_idx" ON "mock_item_uses" ("mock_exam_id","section");--> statement-breakpoint
CREATE UNIQUE INDEX "mock_item_uses_user_id_item_id_key" ON "mock_item_uses" ("user_id","item_id");--> statement-breakpoint
CREATE INDEX "writing_admissions_user_id_local_date_extra_idx" ON "writing_admissions" ("user_id","local_date","extra");--> statement-breakpoint
CREATE INDEX "feedback_status_created_at_idx" ON "feedback" ("status","created_at");--> statement-breakpoint
CREATE INDEX "feedback_user_id_idx" ON "feedback" ("user_id");--> statement-breakpoint
CREATE INDEX "follow_ups_requested_at_idx" ON "follow_ups" ("requested_at");--> statement-breakpoint
CREATE UNIQUE INDEX "follow_ups_user_id_kind_key_key" ON "follow_ups" ("user_id","kind","key");--> statement-breakpoint
CREATE INDEX "goals_brand_opening_id_idx" ON "goals" ("brand_opening_id") WHERE (brand_opening_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "goals_brand_problem_id_idx" ON "goals" ("brand_problem_id") WHERE (brand_problem_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "goals_exam_blueprint_id_idx" ON "goals" ("exam_blueprint_id");--> statement-breakpoint
CREATE INDEX "goals_onboarding_draft_id_onboarding_place_idx" ON "goals" ("onboarding_draft_id","onboarding_place");--> statement-breakpoint
CREATE INDEX "goals_opening_lesson_id_idx" ON "goals" ("opening_lesson_id");--> statement-breakpoint
CREATE INDEX "goals_organization_id_created_at_idx" ON "goals" ("organization_id","created_at") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "goals_primary_course_id_idx" ON "goals" ("primary_course_id");--> statement-breakpoint
CREATE INDEX "goals_product_id_idx" ON "goals" ("product_id");--> statement-breakpoint
CREATE INDEX "goals_product_release_id_idx" ON "goals" ("product_release_id");--> statement-breakpoint
CREATE UNIQUE INDEX "goals_replaces_goal_id_key" ON "goals" ("replaces_goal_id");--> statement-breakpoint
CREATE INDEX "goals_source_course_id_idx" ON "goals" ("source_course_id");--> statement-breakpoint
CREATE INDEX "goals_user_id_status_idx" ON "goals" ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_change_snapshots_change_id_key" ON "plan_change_snapshots" ("change_id");--> statement-breakpoint
CREATE INDEX "plan_changes_plan_id_created_at_idx" ON "plan_changes" ("plan_id","created_at");--> statement-breakpoint
CREATE INDEX "plan_items_chapter_id_idx" ON "plan_items" ("chapter_id");--> statement-breakpoint
CREATE INDEX "plan_items_lesson_id_idx" ON "plan_items" ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_items_plan_id_position_key" ON "plan_items" ("plan_id","position");--> statement-breakpoint
CREATE INDEX "plan_items_skill_id_idx" ON "plan_items" ("skill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plans_goal_id_key" ON "plans" ("goal_id");--> statement-breakpoint
CREATE INDEX "plans_source_skill_ids_idx" ON "plans" USING gin ("source_skill_ids");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_scenarios_chapter_id_level_target_region_key" ON "conversation_scenarios" ("chapter_id","level","target_region");--> statement-breakpoint
CREATE INDEX "language_conversations_chapter_id_idx" ON "language_conversations" ("chapter_id");--> statement-breakpoint
CREATE INDEX "language_conversations_goal_id_idx" ON "language_conversations" ("goal_id");--> statement-breakpoint
CREATE INDEX "language_conversations_memory_fact_id_idx" ON "language_conversations" ("memory_fact_id");--> statement-breakpoint
CREATE INDEX "language_conversations_section_id_idx" ON "language_conversations" ("section_id");--> statement-breakpoint
CREATE UNIQUE INDEX "language_conversations_study_block_id_key" ON "language_conversations" ("study_block_id");--> statement-breakpoint
CREATE INDEX "language_conversations_user_id_created_at_idx" ON "language_conversations" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "language_level_tests_language_target_language_key" ON "language_level_tests" ("language","target_language");--> statement-breakpoint
CREATE UNIQUE INDEX "language_skill_levels_user_id_language_skill_key" ON "language_skill_levels" ("user_id","language","skill");--> statement-breakpoint
CREATE INDEX "learner_call_scenarios_goal_id_created_at_idx" ON "learner_call_scenarios" ("goal_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_call_scenarios_user_id_goal_id_scenario_id_key" ON "learner_call_scenarios" ("user_id","goal_id","scenario_id");--> statement-breakpoint
CREATE INDEX "learner_words_user_id_language_learned_at_idx" ON "learner_words" ("user_id","language","learned_at");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_words_user_id_word_id_key" ON "learner_words" ("user_id","word_id");--> statement-breakpoint
CREATE INDEX "mistake_patterns_user_id_language_created_at_idx" ON "mistake_patterns" ("user_id","language","created_at");--> statement-breakpoint
CREATE INDEX "pronunciation_reviews_sentence_id_idx" ON "pronunciation_reviews" ("sentence_id");--> statement-breakpoint
CREATE INDEX "pronunciation_reviews_user_id_language_due_at_idx" ON "pronunciation_reviews" ("user_id","language","due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pronunciation_reviews_user_id_word_id_key" ON "pronunciation_reviews" ("user_id","word_id");--> statement-breakpoint
CREATE INDEX "pronunciation_reviews_word_id_idx" ON "pronunciation_reviews" ("word_id");--> statement-breakpoint
CREATE INDEX "spoken_takes_disputed_at_created_at_idx" ON "spoken_takes" ("disputed_at","created_at");--> statement-breakpoint
CREATE INDEX "spoken_takes_labeled_by_id_idx" ON "spoken_takes" ("labeled_by_id");--> statement-breakpoint
CREATE INDEX "spoken_takes_user_id_surface_idx" ON "spoken_takes" ("user_id","surface");--> statement-breakpoint
CREATE INDEX "word_meaning_reviews_word_id_idx" ON "word_meaning_reviews" ("word_id");--> statement-breakpoint
CREATE INDEX "attempts_item_id_idx" ON "attempts" ("item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attempts_mock_exam_id_item_id_key" ON "attempts" ("mock_exam_id","item_id");--> statement-breakpoint
CREATE INDEX "attempts_skill_id_idx" ON "attempts" ("skill_id");--> statement-breakpoint
CREATE INDEX "attempts_step_id_idx" ON "attempts" ("step_id");--> statement-breakpoint
CREATE INDEX "attempts_study_session_id_idx" ON "attempts" ("study_session_id");--> statement-breakpoint
CREATE INDEX "attempts_test_answers_user_id_skill_id_idx" ON "attempts" ("user_id","skill_id") WHERE ((mock_exam_id IS NULL) AND (is_placement OR ((item_id IS NOT NULL) AND (NOT from_lesson) AND (study_session_id IS NULL))));--> statement-breakpoint
CREATE INDEX "attempts_user_id_answered_at_idx" ON "attempts" ("user_id","answered_at");--> statement-breakpoint
CREATE INDEX "attempts_user_id_skill_id_idx" ON "attempts" ("user_id","skill_id");--> statement-breakpoint
CREATE INDEX "learner_skills_skill_id_idx" ON "learner_skills" ("skill_id");--> statement-breakpoint
CREATE INDEX "learner_skills_user_id_due_idx" ON "learner_skills" ("user_id","due");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_skills_user_id_skill_id_key" ON "learner_skills" ("user_id","skill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mistake_practice_one_open" ON "mistake_practice_rounds" ("user_id","scope") WHERE (ended_at IS NULL);--> statement-breakpoint
CREATE INDEX "mistakes_attempt_id_idx" ON "mistakes" ("attempt_id");--> statement-breakpoint
CREATE INDEX "mistakes_conversation_id_idx" ON "mistakes" ("conversation_id");--> statement-breakpoint
CREATE INDEX "mistakes_item_id_idx" ON "mistakes" ("item_id");--> statement-breakpoint
CREATE INDEX "mistakes_skill_id_idx" ON "mistakes" ("skill_id");--> statement-breakpoint
CREATE INDEX "mistakes_step_id_idx" ON "mistakes" ("step_id");--> statement-breakpoint
CREATE INDEX "mistakes_user_id_status_created_at_idx" ON "mistakes" ("user_id","status","created_at");--> statement-breakpoint
CREATE INDEX "test_outs_goal_id_finished_at_idx" ON "test_outs" ("goal_id","finished_at");--> statement-breakpoint
CREATE INDEX "test_outs_user_id_idx" ON "test_outs" ("user_id");--> statement-breakpoint
CREATE INDEX "test_out_claims_user_id_idx" ON "test_out_claims" ("user_id");--> statement-breakpoint
CREATE INDEX "learner_sayings_goal_id_idx" ON "learner_sayings" ("goal_id");--> statement-breakpoint
CREATE INDEX "learner_sayings_user_id_removed_at_idx" ON "learner_sayings" ("user_id","removed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_quality_decisions_lesson_id_writer_run_id_phase_key" ON "lesson_quality_decisions" ("lesson_id","writer_run_id","phase");--> statement-breakpoint
CREATE INDEX "lesson_quality_decisions_phase_created_at_idx" ON "lesson_quality_decisions" ("phase","created_at");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_chapter_id_idx" ON "lesson_question_threads" ("chapter_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_goal_id_idx" ON "lesson_question_threads" ("goal_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_item_id_idx" ON "lesson_question_threads" ("item_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_language_conversation_id_idx" ON "lesson_question_threads" ("language_conversation_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_library_lesson_id_idx" ON "lesson_question_threads" ("library_lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_mock_exam_id_idx" ON "lesson_question_threads" ("mock_exam_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_subject_goal_id_idx" ON "lesson_question_threads" ("subject_goal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_chapter_id_key" ON "lesson_question_threads" ("user_id","chapter_id");--> statement-breakpoint
CREATE INDEX "lesson_question_threads_user_id_goal_id_updated_at_id_idx" ON "lesson_question_threads" ("user_id","goal_id","updated_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_item_id_key" ON "lesson_question_threads" ("user_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_language_conversation_id_key" ON "lesson_question_threads" ("user_id","language_conversation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_library_lesson_id_key" ON "lesson_question_threads" ("user_id","library_lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_mock_exam_id_key" ON "lesson_question_threads" ("user_id","mock_exam_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_question_threads_user_id_subject_goal_id_subject_key_key" ON "lesson_question_threads" ("user_id","subject_goal_id","subject_key");--> statement-breakpoint
CREATE INDEX "lesson_questions_created_at_idx" ON "lesson_questions" ("created_at");--> statement-breakpoint
CREATE INDEX "lesson_questions_goal_id_idx" ON "lesson_questions" ("goal_id");--> statement-breakpoint
CREATE INDEX "lesson_questions_library_step_id_idx" ON "lesson_questions" ("library_step_id");--> statement-breakpoint
CREATE INDEX "lesson_questions_plan_change_id_idx" ON "lesson_questions" ("plan_change_id");--> statement-breakpoint
CREATE INDEX "lesson_questions_shared_answer_id_idx" ON "lesson_questions" ("shared_answer_id");--> statement-breakpoint
CREATE INDEX "lesson_questions_thread_id_created_at_idx" ON "lesson_questions" ("thread_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_questions_thread_id_request_id_key" ON "lesson_questions" ("thread_id","request_id");--> statement-breakpoint
CREATE INDEX "teaching_changes_figure_id_idx" ON "teaching_changes" ("figure_id");--> statement-breakpoint
CREATE INDEX "teaching_changes_goal_id_idx" ON "teaching_changes" ("goal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_changes_question_id_key" ON "teaching_changes" ("question_id");--> statement-breakpoint
CREATE INDEX "teaching_changes_saying_id_idx" ON "teaching_changes" ("saying_id");--> statement-breakpoint
CREATE INDEX "teaching_changes_user_id_idx" ON "teaching_changes" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_figures_step_id_form_key" ON "tutor_figures" ("step_id","form");--> statement-breakpoint
CREATE INDEX "tutor_question_activity_conversation_id_idx" ON "tutor_question_activity" ("conversation_id");--> statement-breakpoint
CREATE INDEX "tutor_question_activity_goal_id_asked_at_idx" ON "tutor_question_activity" ("goal_id","asked_at");--> statement-breakpoint
CREATE INDEX "tutor_question_activity_user_id_asked_at_idx" ON "tutor_question_activity" ("user_id","asked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_shared_answers_step_id_suggestion_key" ON "tutor_shared_answers" ("step_id","suggestion");--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_lessons_chapter_id_position_key" ON "chapter_lessons" ("chapter_id","position");--> statement-breakpoint
CREATE INDEX "chapter_lessons_lesson_id_idx" ON "chapter_lessons" ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chapter_mind_maps_chapter_id_key" ON "chapter_mind_maps" ("chapter_id");--> statement-breakpoint
CREATE INDEX "chapter_skills_skill_id_idx" ON "chapter_skills" ("skill_id");--> statement-breakpoint
CREATE INDEX "chapter_sources_source_id_idx" ON "chapter_sources" ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "library_chapters_home_course_id_slug_key" ON "library_chapters" ("home_course_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "library_chapters_language_identity_key_key" ON "library_chapters" ("language","identity_key");--> statement-breakpoint
CREATE INDEX "library_chapters_language_level_normalized_title_idx" ON "library_chapters" ("language","level","normalized_title");--> statement-breakpoint
CREATE INDEX "library_chapters_organization_id_idx" ON "library_chapters" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "library_chapters_owner_id_idx" ON "library_chapters" ("owner_id");--> statement-breakpoint
CREATE INDEX "library_chapters_search_idx" ON "library_chapters" USING gin (library_search_vector((language)::text, (ARRAY[title, normalized_title, description] || objectives)));--> statement-breakpoint
CREATE INDEX "course_chapters_chapter_id_idx" ON "course_chapters" ("chapter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_chapters_course_id_level_position_key" ON "course_chapters" ("course_id","level","position");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_icons_name_key" ON "lesson_icons" ("name");--> statement-breakpoint
CREATE INDEX "lesson_icons_search_idx" ON "lesson_icons" USING gin (library_search_vector('en'::text, (ARRAY[name] || tags))) WHERE (status = 'completed'::"GenerationStatus");--> statement-breakpoint
CREATE INDEX "library_lesson_sources_source_id_idx" ON "library_lesson_sources" ("source_id");--> statement-breakpoint
CREATE INDEX "library_lessons_go_further_course_id_idx" ON "library_lessons" ("go_further_course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "library_lessons_home_chapter_id_slug_key" ON "library_lessons" ("home_chapter_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "library_lessons_language_identity_key_key" ON "library_lessons" ("language","identity_key");--> statement-breakpoint
CREATE INDEX "library_lessons_language_level_normalized_title_idx" ON "library_lessons" ("language","level","normalized_title");--> statement-breakpoint
CREATE INDEX "library_lessons_organization_id_idx" ON "library_lessons" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "library_lessons_owner_id_idx" ON "library_lessons" ("owner_id");--> statement-breakpoint
CREATE INDEX "library_lessons_search_idx" ON "library_lessons" USING gin (library_search_vector((language)::text, ARRAY[title, normalized_title, description, can_do]));--> statement-breakpoint
CREATE INDEX "media_assets_check_owed_at_idx" ON "media_assets" ("check_owed_at");--> statement-breakpoint
CREATE INDEX "media_assets_organization_id_idx" ON "media_assets" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "media_assets_owner_id_idx" ON "media_assets" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_assets_reuse_key_key" ON "media_assets" ("reuse_key");--> statement-breakpoint
CREATE INDEX "step_example_lines_step_id_idx" ON "step_example_lines" ("step_id");--> statement-breakpoint
CREATE UNIQUE INDEX "step_example_lines_user_id_step_id_key" ON "step_example_lines" ("user_id","step_id");--> statement-breakpoint
CREATE INDEX "library_step_option_pictures_media_asset_id_idx" ON "library_step_option_pictures" ("media_asset_id");--> statement-breakpoint
CREATE INDEX "library_step_sources_source_id_idx" ON "library_step_sources" ("source_id");--> statement-breakpoint
CREATE INDEX "library_steps_clips_owed_at_idx" ON "library_steps" ("clips_owed_at");--> statement-breakpoint
CREATE INDEX "library_steps_item_id_idx" ON "library_steps" ("item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "library_steps_lesson_id_version_position_key" ON "library_steps" ("lesson_id","version","position");--> statement-breakpoint
CREATE INDEX "library_steps_media_asset_id_idx" ON "library_steps" ("media_asset_id");--> statement-breakpoint
CREATE INDEX "library_steps_picture_removed_at_idx" ON "library_steps" ("picture_removed_at");--> statement-breakpoint
CREATE INDEX "library_steps_retired_at_idx" ON "library_steps" ("retired_at");--> statement-breakpoint
CREATE INDEX "library_steps_sentence_id_idx" ON "library_steps" ("sentence_id");--> statement-breakpoint
CREATE INDEX "library_steps_skill_id_idx" ON "library_steps" ("skill_id");--> statement-breakpoint
CREATE INDEX "library_steps_source_id_idx" ON "library_steps" ("source_id");--> statement-breakpoint
CREATE INDEX "library_steps_word_id_idx" ON "library_steps" ("word_id");--> statement-breakpoint
CREATE INDEX "live_call_connections_conversation_id_created_at_idx" ON "live_call_connections" ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "live_call_connections_provider_session_id_key" ON "live_call_connections" ("provider_session_id");--> statement-breakpoint
CREATE INDEX "live_call_connections_state_deadline_at_idx" ON "live_call_connections" ("state","deadline_at");--> statement-breakpoint
CREATE INDEX "live_call_connections_user_id_created_at_idx" ON "live_call_connections" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "live_call_connections_user_id_state_idx" ON "live_call_connections" ("user_id","state");--> statement-breakpoint
CREATE INDEX "memory_facts_deleted_at_idx" ON "memory_facts" ("deleted_at");--> statement-breakpoint
CREATE INDEX "memory_facts_superseded_by_id_idx" ON "memory_facts" ("superseded_by_id");--> statement-breakpoint
CREATE INDEX "memory_facts_user_id_category_status_idx" ON "memory_facts" ("user_id","category","status");--> statement-breakpoint
CREATE UNIQUE INDEX "milestones_user_id_kind_key_key" ON "milestones" ("user_id","kind","key");--> statement-breakpoint
CREATE INDEX "learner_mind_maps_mind_map_id_idx" ON "learner_mind_maps" ("mind_map_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_mind_maps_user_id_client_key_key" ON "learner_mind_maps" ("user_id","client_key");--> statement-breakpoint
CREATE INDEX "learner_mind_maps_user_id_created_at_idx" ON "learner_mind_maps" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mind_maps_chapter_id_key" ON "mind_maps" ("chapter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mind_maps_identity_key_language_key" ON "mind_maps" ("identity_key","language");--> statement-breakpoint
CREATE INDEX "mind_maps_owner_id_idx" ON "mind_maps" ("owner_id");--> statement-breakpoint
CREATE INDEX "mind_maps_search_idx" ON "mind_maps" USING gin (library_search_vector((language)::text, ARRAY[title, normalized_title, scope])) WHERE (visibility = 'public'::"LibraryVisibility");--> statement-breakpoint
CREATE UNIQUE INDEX "mind_maps_share_code_key" ON "mind_maps" ("share_code");--> statement-breakpoint
CREATE UNIQUE INDEX "mind_maps_slug_key" ON "mind_maps" ("slug");--> statement-breakpoint
CREATE INDEX "newsletter_subscribers_active_idx" ON "newsletter_subscribers" ("subscribed_at") WHERE (unsubscribed_at IS NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "newsletter_subscribers_email_key" ON "newsletter_subscribers" ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "newsletter_subscribers_user_id_key" ON "newsletter_subscribers" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_codes_device_code_key" ON "device_codes" ("device_code");--> statement-breakpoint
CREATE UNIQUE INDEX "device_codes_user_code_key" ON "device_codes" ("user_code");--> statement-breakpoint
CREATE INDEX "oauth_access_tokens_authorization_code_id_idx" ON "oauth_access_tokens" ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "oauth_access_tokens_client_id_idx" ON "oauth_access_tokens" ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_access_tokens_refresh_id_idx" ON "oauth_access_tokens" ("refresh_id");--> statement-breakpoint
CREATE INDEX "oauth_access_tokens_session_id_idx" ON "oauth_access_tokens" ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_access_tokens_token_key" ON "oauth_access_tokens" ("token");--> statement-breakpoint
CREATE INDEX "oauth_access_tokens_user_id_idx" ON "oauth_access_tokens" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_client_resources_client_id_resource_id_key" ON "oauth_client_resources" ("client_id","resource_id");--> statement-breakpoint
CREATE INDEX "oauth_client_resources_resource_id_idx" ON "oauth_client_resources" ("resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_clients_client_id_key" ON "oauth_clients" ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_clients_user_id_idx" ON "oauth_clients" ("user_id");--> statement-breakpoint
CREATE INDEX "oauth_consents_client_id_idx" ON "oauth_consents" ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_consents_user_id_idx" ON "oauth_consents" ("user_id");--> statement-breakpoint
CREATE INDEX "oauth_refresh_tokens_authorization_code_id_idx" ON "oauth_refresh_tokens" ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "oauth_refresh_tokens_client_id_idx" ON "oauth_refresh_tokens" ("client_id");--> statement-breakpoint
CREATE INDEX "oauth_refresh_tokens_session_id_idx" ON "oauth_refresh_tokens" ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_refresh_tokens_token_key" ON "oauth_refresh_tokens" ("token");--> statement-breakpoint
CREATE INDEX "oauth_refresh_tokens_user_id_idx" ON "oauth_refresh_tokens" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_resources_identifier_key" ON "oauth_resources" ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_understandings_user_id_language_normalized_prompt_key" ON "goal_understandings" ("user_id","language","normalized_prompt");--> statement-breakpoint
CREATE INDEX "instrument_waitlist_entries_normalized_instrument_idx" ON "instrument_waitlist_entries" ("normalized_instrument");--> statement-breakpoint
CREATE UNIQUE INDEX "instrument_waitlist_entries_user_id_normalized_instrument_key" ON "instrument_waitlist_entries" ("user_id","normalized_instrument");--> statement-breakpoint
CREATE INDEX "onboarding_drafts_brand_problem_id_idx" ON "onboarding_drafts" ("brand_problem_id") WHERE (brand_problem_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "onboarding_drafts_organization_id_created_at_idx" ON "onboarding_drafts" ("organization_id","created_at") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "onboarding_drafts_user_id_updated_at_idx" ON "onboarding_drafts" ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "product_releases_product_id_normalized_name_key" ON "product_releases" ("product_id","normalized_name");--> statement-breakpoint
CREATE UNIQUE INDEX "product_releases_product_id_slug_key" ON "product_releases" ("product_id","slug");--> statement-breakpoint
CREATE INDEX "product_releases_source_id_idx" ON "product_releases" ("source_id");--> statement-breakpoint
CREATE INDEX "products_aliases_idx" ON "products" USING gin ("aliases");--> statement-breakpoint
CREATE INDEX "products_docs_source_id_idx" ON "products" ("docs_source_id");--> statement-breakpoint
CREATE INDEX "products_normalized_name_idx" ON "products" ("normalized_name");--> statement-breakpoint
CREATE UNIQUE INDEX "products_organization_id_normalized_name_key" ON "products" ("organization_id","normalized_name");--> statement-breakpoint
CREATE UNIQUE INDEX "products_organization_id_slug_key" ON "products" ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "products_releases_source_id_idx" ON "products" ("releases_source_id");--> statement-breakpoint
CREATE INDEX "products_website_document_id_idx" ON "products" ("website_document_id");--> statement-breakpoint
CREATE INDEX "products_website_source_id_idx" ON "products" ("website_source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_conditions_user_id_condition_key" ON "learner_conditions" ("user_id","condition");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_answers_user_id_question_key" ON "profile_answers" ("user_id","question");--> statement-breakpoint
CREATE INDEX "daily_progress_date_idx" ON "daily_progress" ("date");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_progress_user_id_date_key" ON "daily_progress" ("user_id","date");--> statement-breakpoint
CREATE INDEX "daily_progress_user_id_day_of_week_idx" ON "daily_progress" ("user_id","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "user_progress_user_id_key" ON "user_progress" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_lessons_user_id_lesson_id_key" ON "saved_lessons" ("user_id","lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_mind_maps_user_id_kind_target_id_key" ON "saved_mind_maps" ("user_id","kind","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "answer_explanations_item_id_normalized_answer_language_key" ON "answer_explanations" ("item_id","normalized_answer","language");--> statement-breakpoint
CREATE UNIQUE INDEX "answer_explanations_step_id_normalized_answer_language_key" ON "answer_explanations" ("step_id","normalized_answer","language");--> statement-breakpoint
CREATE INDEX "item_sets_exam_blueprint_id_idx" ON "item_sets" ("exam_blueprint_id");--> statement-breakpoint
CREATE INDEX "item_sets_media_asset_id_idx" ON "item_sets" ("media_asset_id");--> statement-breakpoint
CREATE INDEX "items_exam_blueprint_id_idx" ON "items" ("exam_blueprint_id");--> statement-breakpoint
CREATE INDEX "items_media_asset_id_idx" ON "items" ("media_asset_id");--> statement-breakpoint
CREATE INDEX "items_organization_id_idx" ON "items" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "items_set_id_idx" ON "items" ("set_id");--> statement-breakpoint
CREATE INDEX "items_skill_id_format_idx" ON "items" ("skill_id","format");--> statement-breakpoint
CREATE INDEX "items_source_id_idx" ON "items" ("source_id");--> statement-breakpoint
CREATE INDEX "lesson_skills_skill_id_idx" ON "lesson_skills" ("skill_id");--> statement-breakpoint
CREATE INDEX "skill_prerequisites_prerequisite_id_idx" ON "skill_prerequisites" ("prerequisite_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skills_language_identity_key_key" ON "skills" ("language","identity_key");--> statement-breakpoint
CREATE INDEX "skills_language_normalized_name_idx" ON "skills" ("language","normalized_name");--> statement-breakpoint
CREATE INDEX "skills_merged_into_id_idx" ON "skills" ("merged_into_id");--> statement-breakpoint
CREATE INDEX "skills_organization_id_idx" ON "skills" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "skills_owner_id_idx" ON "skills" ("owner_id");--> statement-breakpoint
CREATE INDEX "skills_search_idx" ON "skills" USING gin (library_search_vector((language)::text, ARRAY[name, normalized_name, description]));--> statement-breakpoint
CREATE INDEX "content_review_flags_item_id_status_idx" ON "content_review_flags" ("item_id","status");--> statement-breakpoint
CREATE INDEX "content_review_flags_lesson_id_status_idx" ON "content_review_flags" ("lesson_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "content_review_flags_notice_id_item_id_key" ON "content_review_flags" ("notice_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "content_review_flags_notice_id_lesson_id_key" ON "content_review_flags" ("notice_id","lesson_id");--> statement-breakpoint
CREATE INDEX "content_review_flags_status_created_at_idx" ON "content_review_flags" ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_blueprint_words_exam_blueprint_id_language_key" ON "exam_blueprint_words" ("exam_blueprint_id","language");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_blueprints_language_identity_key_key" ON "exam_blueprints" ("language","identity_key");--> statement-breakpoint
CREATE INDEX "exam_blueprints_next_check_at_idx" ON "exam_blueprints" ("next_check_at");--> statement-breakpoint
CREATE INDEX "exam_blueprints_owner_id_idx" ON "exam_blueprints" ("owner_id");--> statement-breakpoint
CREATE INDEX "exam_blueprints_search_idx" ON "exam_blueprints" USING gin (library_search_vector((language)::text, ARRAY[name, board, role, replace(identity_key, '-'::text, ' '::text)])) WHERE (visibility = 'public'::"LibraryVisibility");--> statement-breakpoint
CREATE INDEX "exam_blueprints_source_id_idx" ON "exam_blueprints" ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_course_weights_exam_blueprint_id_target_key_year_key" ON "exam_course_weights" ("exam_blueprint_id","target_key","year");--> statement-breakpoint
CREATE UNIQUE INDEX "localized_exam_skill_graphs_exam_blueprint_id_language_key" ON "localized_exam_skill_graphs" ("exam_blueprint_id","language");--> statement-breakpoint
CREATE INDEX "localized_exam_skill_graphs_primary_course_id_idx" ON "localized_exam_skill_graphs" ("primary_course_id");--> statement-breakpoint
CREATE INDEX "goal_sources_source_id_idx" ON "goal_sources" ("source_id");--> statement-breakpoint
CREATE INDEX "language_skill_graphs_primary_course_id_idx" ON "language_skill_graphs" ("primary_course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "language_skill_graphs_prompt_key_key" ON "language_skill_graphs" ("prompt_key");--> statement-breakpoint
CREATE INDEX "learner_sources_source_id_idx" ON "learner_sources" ("source_id");--> statement-breakpoint
CREATE INDEX "learner_sources_user_id_created_at_idx" ON "learner_sources" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_sources_user_id_source_id_key" ON "learner_sources" ("user_id","source_id");--> statement-breakpoint
CREATE INDEX "source_change_notices_exam_blueprint_id_created_at_idx" ON "source_change_notices" ("exam_blueprint_id","created_at");--> statement-breakpoint
CREATE INDEX "source_change_notices_source_id_created_at_idx" ON "source_change_notices" ("source_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "source_lookups_kind_issuer_language_name_key" ON "source_lookups" ("kind","issuer","language","name");--> statement-breakpoint
CREATE INDEX "source_lookups_source_id_idx" ON "source_lookups" ("source_id");--> statement-breakpoint
CREATE INDEX "source_redirects_to_id_idx" ON "source_redirects" ("to_id");--> statement-breakpoint
CREATE INDEX "source_redirects_user_id_idx" ON "source_redirects" ("user_id");--> statement-breakpoint
CREATE INDEX "source_uploads_source_id_idx" ON "source_uploads" ("source_id");--> statement-breakpoint
CREATE INDEX "source_uploads_user_id_idx" ON "source_uploads" ("user_id");--> statement-breakpoint
CREATE INDEX "sources_content_hash_idx" ON "sources" ("content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "sources_language_identity_key_key" ON "sources" ("language","identity_key");--> statement-breakpoint
CREATE INDEX "sources_next_check_at_idx" ON "sources" ("next_check_at");--> statement-breakpoint
CREATE INDEX "sources_organization_id_idx" ON "sources" ("organization_id") WHERE (organization_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX "sources_owner_id_idx" ON "sources" ("owner_id");--> statement-breakpoint
CREATE INDEX "sources_replaced_by_id_idx" ON "sources" ("replaced_by_id");--> statement-breakpoint
CREATE INDEX "sources_search_idx" ON "sources" USING gin (library_search_vector((language)::text, ARRAY[title, publisher, url]));--> statement-breakpoint
CREATE INDEX "sources_unnoticed_changed_at_idx" ON "sources" ("unnoticed_changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "target_cutoffs_exam_blueprint_id_target_key_year_key" ON "target_cutoffs" ("exam_blueprint_id","target_key","year");--> statement-breakpoint
CREATE INDEX "staff_job_items_job_id_status_position_idx" ON "staff_job_items" ("job_id","status","position");--> statement-breakpoint
CREATE INDEX "learning_events_content_ids_idx" ON "learning_events" USING gin ("content_ids" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "learning_events_local_date_idx" ON "learning_events" ("local_date");--> statement-breakpoint
CREATE INDEX "learning_events_user_id_hour_idx" ON "learning_events" ("user_id","hour");--> statement-breakpoint
CREATE INDEX "learning_events_user_id_lesson_kind_id_idx" ON "learning_events" ("user_id","lesson_kind","id");--> statement-breakpoint
CREATE INDEX "learning_events_user_id_local_date_idx" ON "learning_events" ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "study_reminders_push_session_id_idx" ON "study_reminders" ("push_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "study_reminders_push_token_key" ON "study_reminders" ("push_token");--> statement-breakpoint
CREATE UNIQUE INDEX "study_reminders_user_id_key" ON "study_reminders" ("user_id");--> statement-breakpoint
CREATE INDEX "study_session_blocks_lesson_id_idx" ON "study_session_blocks" ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "study_session_blocks_mistakes_plan_id_mistakes_stage_key" ON "study_session_blocks" ("mistakes_plan_id","mistakes_stage");--> statement-breakpoint
CREATE UNIQUE INDEX "study_session_blocks_session_id_position_key" ON "study_session_blocks" ("session_id","position");--> statement-breakpoint
CREATE INDEX "study_sessions_goal_id_idx" ON "study_sessions" ("goal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "study_sessions_user_id_goal_id_local_date_key" ON "study_sessions" ("user_id","goal_id","local_date");--> statement-breakpoint
CREATE INDEX "study_sessions_user_id_local_date_idx" ON "study_sessions" ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "model_grades_user_id_question_id_created_at_idx" ON "model_grades" ("user_id","question_id","created_at");--> statement-breakpoint
CREATE INDEX "usage_records_target_id_kind_idx" ON "usage_records" ("target_id","kind");--> statement-breakpoint
CREATE INDEX "usage_records_user_id_created_at_idx" ON "usage_records" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "usage_records_user_id_kind_counted_at_idx" ON "usage_records" ("user_id","kind","counted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "usage_records_user_id_kind_target_id_key" ON "usage_records" ("user_id","kind","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "learner_languages_user_id_language_key" ON "learner_languages" ("user_id","language");--> statement-breakpoint
CREATE UNIQUE INDEX "user_learning_profiles_active_goal_id_key" ON "user_learning_profiles" ("active_goal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_learning_profiles_user_id_key" ON "user_learning_profiles" ("user_id");--> statement-breakpoint
CREATE INDEX "lesson_sentences_orders_owed_at_lesson_id_idx" ON "lesson_sentences" ("orders_owed_at","lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_sentences_sentence_id_idx" ON "lesson_sentences" ("sentence_id");--> statement-breakpoint
CREATE INDEX "lesson_words_word_id_idx" ON "lesson_words" ("word_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sentences_organization_id_target_language_sentence_key" ON "sentences" ("organization_id","target_language","sentence");--> statement-breakpoint
CREATE UNIQUE INDEX "word_pronunciations_word_id_user_language_key" ON "word_pronunciations" ("word_id","user_language");--> statement-breakpoint
CREATE UNIQUE INDEX "words_organization_id_target_language_word_reading_key_key" ON "words" ("organization_id","target_language","word","reading_key");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "restore_keys" ADD CONSTRAINT "restore_keys_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "anonymous_exam_results" ADD CONSTRAINT "anonymous_exam_results_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "anonymous_first_answers" ADD CONSTRAINT "anonymous_first_answers_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "anonymous_mock_answers" ADD CONSTRAINT "anonymous_mock_answers_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_asked_id_fkey" FOREIGN KEY ("asked_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_original_id_fkey" FOREIGN KEY ("original_id") REFERENCES "academy_courses"("course_id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "academy_shelves"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_shelf_titles" ADD CONSTRAINT "academy_shelf_titles_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "academy_shelves"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_shelves" ADD CONSTRAINT "academy_shelves_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "academy_writes" ADD CONSTRAINT "academy_writes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_bill_notices" ADD CONSTRAINT "brand_bill_notices_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_charges" ADD CONSTRAINT "brand_charges_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_settled_by_id_fkey" FOREIGN KEY ("settled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_document_sources" ADD CONSTRAINT "brand_document_sources_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "brand_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_document_sources" ADD CONSTRAINT "brand_document_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_documents" ADD CONSTRAINT "brand_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_domains" ADD CONSTRAINT "brand_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_guest_spend_days" ADD CONSTRAINT "brand_guest_spend_days_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_hidden_id_fkey" FOREIGN KEY ("hidden_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_holds" ADD CONSTRAINT "brand_holds_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_pages" ADD CONSTRAINT "brand_pages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_past_addresses" ADD CONSTRAINT "brand_past_addresses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_current_goal_id_fkey" FOREIGN KEY ("current_goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_periods" ADD CONSTRAINT "brand_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_periods" ADD CONSTRAINT "brand_periods_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_problem_products" ADD CONSTRAINT "brand_problem_products_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "brand_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_problem_products" ADD CONSTRAINT "brand_problem_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "brand_sites" ADD CONSTRAINT "brand_sites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "code_runs" ADD CONSTRAINT "code_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_fixes" ADD CONSTRAINT "content_fixes_decider_id_fkey" FOREIGN KEY ("decider_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_fixes" ADD CONSTRAINT "content_fixes_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_fixes" ADD CONSTRAINT "content_fixes_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_fixes" ADD CONSTRAINT "content_fixes_reverts_id_fkey" FOREIGN KEY ("reverts_id") REFERENCES "content_fixes"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "course_categories" ADD CONSTRAINT "course_categories_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "course_families"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_product_release_id_fkey" FOREIGN KEY ("product_release_id") REFERENCES "product_releases"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_listed_as_id_fkey" FOREIGN KEY ("listed_as_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "data_tables" ADD CONSTRAINT "data_tables_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lesson_data_tables" ADD CONSTRAINT "library_lesson_data_tables_data_table_id_fkey" FOREIGN KEY ("data_table_id") REFERENCES "data_tables"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lesson_data_tables" ADD CONSTRAINT "library_lesson_data_tables_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "evaluation_runs" ADD CONSTRAINT "evaluation_runs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "evaluation_runs" ADD CONSTRAINT "evaluation_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_exam_answers" ADD CONSTRAINT "mock_exam_answers_mock_exam_id_fkey" FOREIGN KEY ("mock_exam_id") REFERENCES "mock_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_exams" ADD CONSTRAINT "mock_exams_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "study_session_blocks"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_exams" ADD CONSTRAINT "mock_exams_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_exams" ADD CONSTRAINT "mock_exams_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_exams" ADD CONSTRAINT "mock_exams_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_item_uses" ADD CONSTRAINT "mock_item_uses_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_item_uses" ADD CONSTRAINT "mock_item_uses_mock_exam_id_fkey" FOREIGN KEY ("mock_exam_id") REFERENCES "mock_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mock_item_uses" ADD CONSTRAINT "mock_item_uses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "writing_admissions" ADD CONSTRAINT "writing_admissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_brand_opening_id_fkey" FOREIGN KEY ("brand_opening_id") REFERENCES "brand_openings"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_brand_problem_id_fkey" FOREIGN KEY ("brand_problem_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_onboarding_draft_id_fkey" FOREIGN KEY ("onboarding_draft_id") REFERENCES "onboarding_drafts"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_opening_lesson_id_fkey" FOREIGN KEY ("opening_lesson_id") REFERENCES "library_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_primary_course_id_fkey" FOREIGN KEY ("primary_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_product_release_id_fkey" FOREIGN KEY ("product_release_id") REFERENCES "product_releases"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_replaces_goal_id_fkey" FOREIGN KEY ("replaces_goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_source_course_id_fkey" FOREIGN KEY ("source_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_change_snapshots" ADD CONSTRAINT "plan_change_snapshots_change_id_fkey" FOREIGN KEY ("change_id") REFERENCES "plan_changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skill_outline_asks" ADD CONSTRAINT "skill_outline_asks_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "conversation_scenarios" ADD CONSTRAINT "conversation_scenarios_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_conversations" ADD CONSTRAINT "language_conversations_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_conversations" ADD CONSTRAINT "language_conversations_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_conversations" ADD CONSTRAINT "language_conversations_memory_fact_id_fkey" FOREIGN KEY ("memory_fact_id") REFERENCES "memory_facts"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_conversations" ADD CONSTRAINT "language_conversations_study_block_id_fkey" FOREIGN KEY ("study_block_id") REFERENCES "study_session_blocks"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_conversations" ADD CONSTRAINT "language_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_skill_levels" ADD CONSTRAINT "language_skill_levels_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_call_scenarios" ADD CONSTRAINT "learner_call_scenarios_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_call_scenarios" ADD CONSTRAINT "learner_call_scenarios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_words" ADD CONSTRAINT "learner_words_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistake_patterns" ADD CONSTRAINT "mistake_patterns_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "pronunciation_reviews" ADD CONSTRAINT "pronunciation_reviews_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sentences"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "pronunciation_reviews" ADD CONSTRAINT "pronunciation_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "pronunciation_reviews" ADD CONSTRAINT "pronunciation_reviews_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "spoken_takes" ADD CONSTRAINT "spoken_takes_labeled_by_id_fkey" FOREIGN KEY ("labeled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "spoken_takes" ADD CONSTRAINT "spoken_takes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "word_meaning_reviews" ADD CONSTRAINT "word_meaning_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_mock_exam_id_fkey" FOREIGN KEY ("mock_exam_id") REFERENCES "mock_exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_study_session_id_fkey" FOREIGN KEY ("study_session_id") REFERENCES "study_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_skills" ADD CONSTRAINT "learner_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_skills" ADD CONSTRAINT "learner_skills_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistake_practice_rounds" ADD CONSTRAINT "mistake_practice_rounds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "language_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mistakes" ADD CONSTRAINT "mistakes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "test_outs" ADD CONSTRAINT "test_outs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "test_outs" ADD CONSTRAINT "test_outs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "test_out_claims" ADD CONSTRAINT "test_out_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_sayings" ADD CONSTRAINT "learner_sayings_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_sayings" ADD CONSTRAINT "learner_sayings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_quality_decisions" ADD CONSTRAINT "lesson_quality_decisions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_language_conversation_id_fkey" FOREIGN KEY ("language_conversation_id") REFERENCES "language_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_library_lesson_id_fkey" FOREIGN KEY ("library_lesson_id") REFERENCES "library_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_mock_exam_id_fkey" FOREIGN KEY ("mock_exam_id") REFERENCES "mock_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_subject_goal_id_fkey" FOREIGN KEY ("subject_goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_question_threads" ADD CONSTRAINT "lesson_question_threads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_library_step_id_fkey" FOREIGN KEY ("library_step_id") REFERENCES "library_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_plan_change_id_fkey" FOREIGN KEY ("plan_change_id") REFERENCES "plan_changes"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_shared_answer_id_fkey" FOREIGN KEY ("shared_answer_id") REFERENCES "tutor_shared_answers"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "lesson_question_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_figure_id_fkey" FOREIGN KEY ("figure_id") REFERENCES "tutor_figures"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "lesson_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_saying_id_fkey" FOREIGN KEY ("saying_id") REFERENCES "learner_sayings"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "teaching_changes" ADD CONSTRAINT "teaching_changes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_figures" ADD CONSTRAINT "tutor_figures_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_question_activity" ADD CONSTRAINT "tutor_question_activity_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_question_activity" ADD CONSTRAINT "tutor_question_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "tutor_shared_answers" ADD CONSTRAINT "tutor_shared_answers_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_lessons" ADD CONSTRAINT "chapter_lessons_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_lessons" ADD CONSTRAINT "chapter_lessons_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_mind_maps" ADD CONSTRAINT "chapter_mind_maps_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_skills" ADD CONSTRAINT "chapter_skills_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_skills" ADD CONSTRAINT "chapter_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_chapters" ADD CONSTRAINT "library_chapters_home_course_id_fkey" FOREIGN KEY ("home_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_chapters" ADD CONSTRAINT "library_chapters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_chapters" ADD CONSTRAINT "library_chapters_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "course_chapters" ADD CONSTRAINT "course_chapters_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "course_chapters" ADD CONSTRAINT "course_chapters_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lesson_sources" ADD CONSTRAINT "library_lesson_sources_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lesson_sources" ADD CONSTRAINT "library_lesson_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_go_further_course_id_fkey" FOREIGN KEY ("go_further_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_home_chapter_id_fkey" FOREIGN KEY ("home_chapter_id") REFERENCES "library_chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "step_example_lines" ADD CONSTRAINT "step_example_lines_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "step_example_lines" ADD CONSTRAINT "step_example_lines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_step_option_pictures" ADD CONSTRAINT "library_step_option_pictures_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_step_option_pictures" ADD CONSTRAINT "library_step_option_pictures_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_step_sources" ADD CONSTRAINT "library_step_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_step_sources" ADD CONSTRAINT "library_step_sources_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sentences"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "library_steps" ADD CONSTRAINT "library_steps_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "live_call_connections" ADD CONSTRAINT "live_call_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "memory_facts" ADD CONSTRAINT "memory_facts_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "memory_facts"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "memory_facts" ADD CONSTRAINT "memory_facts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_mind_maps" ADD CONSTRAINT "learner_mind_maps_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_mind_maps" ADD CONSTRAINT "learner_mind_maps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "newsletter_subscribers" ADD CONSTRAINT "newsletter_subscribers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ADD CONSTRAINT "oauth_access_tokens_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ADD CONSTRAINT "oauth_access_tokens_refresh_id_fkey" FOREIGN KEY ("refresh_id") REFERENCES "oauth_refresh_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ADD CONSTRAINT "oauth_access_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ADD CONSTRAINT "oauth_access_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_client_resources" ADD CONSTRAINT "oauth_client_resources_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_client_resources" ADD CONSTRAINT "oauth_client_resources_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "oauth_resources"("identifier") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_clients" ADD CONSTRAINT "oauth_clients_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_consents" ADD CONSTRAINT "oauth_consents_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_consents" ADD CONSTRAINT "oauth_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_understandings" ADD CONSTRAINT "goal_understandings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "instrument_waitlist_entries" ADD CONSTRAINT "instrument_waitlist_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_brand_hold_id_fkey" FOREIGN KEY ("brand_hold_id") REFERENCES "brand_holds"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_brand_problem_id_fkey" FOREIGN KEY ("brand_problem_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "onboarding_missions" ADD CONSTRAINT "onboarding_missions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "product_releases" ADD CONSTRAINT "product_releases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "product_releases" ADD CONSTRAINT "product_releases_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_docs_source_id_fkey" FOREIGN KEY ("docs_source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_releases_source_id_fkey" FOREIGN KEY ("releases_source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_website_document_id_fkey" FOREIGN KEY ("website_document_id") REFERENCES "brand_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_website_source_id_fkey" FOREIGN KEY ("website_source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_conditions" ADD CONSTRAINT "learner_conditions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "profile_answers" ADD CONSTRAINT "profile_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "daily_progress" ADD CONSTRAINT "daily_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_lessons" ADD CONSTRAINT "saved_lessons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_mind_maps" ADD CONSTRAINT "saved_mind_maps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "answer_explanations" ADD CONSTRAINT "answer_explanations_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "answer_explanations" ADD CONSTRAINT "answer_explanations_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "item_sets" ADD CONSTRAINT "item_sets_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "item_sets" ADD CONSTRAINT "item_sets_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "item_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_skills" ADD CONSTRAINT "lesson_skills_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_skills" ADD CONSTRAINT "lesson_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skill_prerequisites" ADD CONSTRAINT "skill_prerequisites_prerequisite_id_fkey" FOREIGN KEY ("prerequisite_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skill_prerequisites" ADD CONSTRAINT "skill_prerequisites_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_review_flags" ADD CONSTRAINT "content_review_flags_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_review_flags" ADD CONSTRAINT "content_review_flags_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "content_review_flags" ADD CONSTRAINT "content_review_flags_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "source_change_notices"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_blueprint_words" ADD CONSTRAINT "exam_blueprint_words_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_blueprints" ADD CONSTRAINT "exam_blueprints_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_blueprints" ADD CONSTRAINT "exam_blueprints_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "exam_course_weights" ADD CONSTRAINT "exam_course_weights_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "localized_exam_skill_graphs" ADD CONSTRAINT "localized_exam_skill_graphs_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "localized_exam_skill_graphs" ADD CONSTRAINT "localized_exam_skill_graphs_primary_course_id_fkey" FOREIGN KEY ("primary_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "language_skill_graphs" ADD CONSTRAINT "language_skill_graphs_primary_course_id_fkey" FOREIGN KEY ("primary_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_sources" ADD CONSTRAINT "learner_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_sources" ADD CONSTRAINT "learner_sources_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_change_notices" ADD CONSTRAINT "source_change_notices_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_change_notices" ADD CONSTRAINT "source_change_notices_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_lookups" ADD CONSTRAINT "source_lookups_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_redirects" ADD CONSTRAINT "source_redirects_to_id_fkey" FOREIGN KEY ("to_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_redirects" ADD CONSTRAINT "source_redirects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_uploads" ADD CONSTRAINT "source_uploads_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "source_uploads" ADD CONSTRAINT "source_uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "target_cutoffs" ADD CONSTRAINT "target_cutoffs_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "staff_job_items" ADD CONSTRAINT "staff_job_items_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "staff_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learning_events" ADD CONSTRAINT "learning_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_reminders" ADD CONSTRAINT "study_reminders_push_session_id_fkey" FOREIGN KEY ("push_session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_reminders" ADD CONSTRAINT "study_reminders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_session_blocks" ADD CONSTRAINT "study_session_blocks_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_session_blocks" ADD CONSTRAINT "study_session_blocks_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "study_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "model_grades" ADD CONSTRAINT "model_grades_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "learner_languages" ADD CONSTRAINT "learner_languages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "user_learning_profiles" ADD CONSTRAINT "user_learning_profiles_active_goal_id_fkey" FOREIGN KEY ("active_goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "user_learning_profiles" ADD CONSTRAINT "user_learning_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_sentences" ADD CONSTRAINT "lesson_sentences_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_sentences" ADD CONSTRAINT "lesson_sentences_sentence_id_fkey" FOREIGN KEY ("sentence_id") REFERENCES "sentences"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_words" ADD CONSTRAINT "lesson_words_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "lesson_words" ADD CONSTRAINT "lesson_words_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "sentences" ADD CONSTRAINT "sentences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "word_pronunciations" ADD CONSTRAINT "word_pronunciations_word_id_fkey" FOREIGN KEY ("word_id") REFERENCES "words"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "words" ADD CONSTRAINT "words_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
CREATE TRIGGER changed_exam_wording AFTER UPDATE OF name, role, language, edition, structure, topic_frequency ON public.exam_blueprints FOR EACH ROW WHEN (((((((old.name IS DISTINCT FROM new.name) OR (old.role IS DISTINCT FROM new.role)) OR ((old.language)::text IS DISTINCT FROM (new.language)::text)) OR (old.edition IS DISTINCT FROM new.edition)) OR (old.structure IS DISTINCT FROM new.structure)) OR (old.topic_frequency IS DISTINCT FROM new.topic_frequency))) EXECUTE FUNCTION owe_changed_exam_wording();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER study_session_blocks_finished_on_required AFTER INSERT OR UPDATE OF status, finished_on ON public.study_session_blocks DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_block_finish_day();--> statement-breakpoint
CREATE TRIGGER tutor_question_asked AFTER INSERT ON public.lesson_questions FOR EACH ROW EXECUTE FUNCTION record_tutor_question_activity();--> statement-breakpoint
INSERT INTO public.oauth_clients (id, client_id, client_secret, client_discovery_id, disabled, skip_consent, enable_end_session, subject_type, scopes, client_credentials_scopes, user_id, created_at, updated_at, name, uri, icon, contacts, tos, policy, software_id, software_version, software_statement, redirect_uris, post_logout_redirect_uris, backchannel_logout_uri, backchannel_logout_session_required, token_endpoint_auth_method, application_type, jwks, jwks_uri, grant_types, response_types, require_pkce, dpop_bound_access_tokens, reference_id, metadata) VALUES ('01a2a9ef-e678-7ce6-943d-ae8f5d6b598c', 'zoonk-cli', NULL, NULL, false, NULL, NULL, NULL, '{staff:read,staff:propose,offline_access,staff:repair}', '{}', NULL, '2026-12-24 18:23:21.337', '2026-12-24 18:23:21.337', 'Zoonk CLI', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{}', NULL, NULL, NULL, 'none', 'native', NULL, NULL, '{urn:ietf:params:oauth:grant-type:device_code,refresh_token}', '{}', NULL, false, NULL, NULL);--> statement-breakpoint
INSERT INTO public.oauth_clients (id, client_id, client_secret, client_discovery_id, disabled, skip_consent, enable_end_session, subject_type, scopes, client_credentials_scopes, user_id, created_at, updated_at, name, uri, icon, contacts, tos, policy, software_id, software_version, software_statement, redirect_uris, post_logout_redirect_uris, backchannel_logout_uri, backchannel_logout_session_required, token_endpoint_auth_method, application_type, jwks, jwks_uri, grant_types, response_types, require_pkce, dpop_bound_access_tokens, reference_id, metadata) VALUES ('01a2a9ef-e862-777c-9a1d-ac7b490c29e9', 'zoonk-brands-cli', NULL, NULL, false, NULL, NULL, NULL, '{brand:read,brand:propose,offline_access}', '{}', NULL, '2026-12-24 18:23:21.826', '2026-12-24 18:23:21.826', 'Zoonk command line', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{}', NULL, NULL, NULL, 'none', 'native', NULL, NULL, '{urn:ietf:params:oauth:grant-type:device_code,refresh_token}', '{}', true, false, NULL, NULL);--> statement-breakpoint
INSERT INTO public.oauth_clients (id, client_id, client_secret, client_discovery_id, disabled, skip_consent, enable_end_session, subject_type, scopes, client_credentials_scopes, user_id, created_at, updated_at, name, uri, icon, contacts, tos, policy, software_id, software_version, software_statement, redirect_uris, post_logout_redirect_uris, backchannel_logout_uri, backchannel_logout_session_required, token_endpoint_auth_method, application_type, jwks, jwks_uri, grant_types, response_types, require_pkce, dpop_bound_access_tokens, reference_id, metadata) VALUES ('01a2a9ef-e862-77de-92c7-d68644ccbdba', 'zoonk-cursor', NULL, NULL, false, NULL, NULL, NULL, '{brand:read,brand:propose,offline_access}', '{}', NULL, '2026-12-24 18:23:21.826', '2026-12-24 18:23:21.829', 'Grok Build', 'https://grok.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{http://localhost:8787/callback,https://www.cursor.com/agents/mcp/oauth/callback,cursor://anysphere.cursor-mcp/oauth/callback}', NULL, NULL, NULL, 'none', 'native', NULL, NULL, '{authorization_code,refresh_token}', '{code}', true, false, NULL, NULL);--> statement-breakpoint
INSERT INTO public.oauth_clients (id, client_id, client_secret, client_discovery_id, disabled, skip_consent, enable_end_session, subject_type, scopes, client_credentials_scopes, user_id, created_at, updated_at, name, uri, icon, contacts, tos, policy, software_id, software_version, software_statement, redirect_uris, post_logout_redirect_uris, backchannel_logout_uri, backchannel_logout_session_required, token_endpoint_auth_method, application_type, jwks, jwks_uri, grant_types, response_types, require_pkce, dpop_bound_access_tokens, reference_id, metadata) VALUES ('01a2a9ef-e864-7f64-9979-7fcb0e3ed462', 'zoonk-grok', NULL, NULL, false, NULL, NULL, NULL, '{brand:read,brand:propose,offline_access}', '{}', NULL, '2026-12-24 18:23:21.829', '2026-12-24 18:23:21.829', 'Grok Build terminal', 'https://grok.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{http://127.0.0.1/callback}', NULL, NULL, NULL, 'none', 'native', NULL, NULL, '{authorization_code,refresh_token}', '{code}', true, false, NULL, NULL);--> statement-breakpoint
INSERT INTO public.oauth_clients (id, client_id, client_secret, client_discovery_id, disabled, skip_consent, enable_end_session, subject_type, scopes, client_credentials_scopes, user_id, created_at, updated_at, name, uri, icon, contacts, tos, policy, software_id, software_version, software_statement, redirect_uris, post_logout_redirect_uris, backchannel_logout_uri, backchannel_logout_session_required, token_endpoint_auth_method, application_type, jwks, jwks_uri, grant_types, response_types, require_pkce, dpop_bound_access_tokens, reference_id, metadata) VALUES ('01a2a9ef-e864-7f92-b3cd-cba40f1b3f3f', 'zoonk-muse', NULL, NULL, false, NULL, NULL, NULL, '{brand:read,brand:propose,offline_access}', '{}', NULL, '2026-12-24 18:23:21.829', '2026-12-24 18:23:21.829', 'Muse Code', 'https://muse.ai', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '{http://127.0.0.1/oauth/callback}', NULL, NULL, NULL, 'none', 'native', NULL, NULL, '{authorization_code,refresh_token}', '{code}', true, false, NULL, NULL);
