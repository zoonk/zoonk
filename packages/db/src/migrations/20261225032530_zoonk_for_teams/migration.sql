-- One round trip, with what learners write to locked first, so the release still running waits a moment instead
-- of deadlocking with this. Only the last two change shape, so everything else can still be read.
LOCK TABLE "users", "organizations", "subscriptions", "courses", "library_chapters", "library_lessons", "skills",
  "sources", "media_assets", "items", "brand_documents" IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE "sessions", "live_call_connections" IN ACCESS EXCLUSIVE MODE;

-- Written by drizzle-kit from the tables:
CREATE TYPE "BrandChargeWork" AS ENUM('new_lesson', 'call', 'chat', 'help');
CREATE TYPE "ContractPriceUnit" AS ENUM('everyone', 'personMonth');
CREATE TYPE "ContractProduct" AS ENUM('schools', 'teams', 'brands');
CREATE TYPE "ContractState" AS ENUM('asked', 'agreed', 'declined');
CREATE TYPE "LiveCallPurpose" AS ENUM('conversation', 'practice');
CREATE TYPE "PracticeChannel" AS ENUM('phone', 'chat', 'colleague');
CREATE TYPE "PracticeEnding" AS ENUM('they_left', 'person_left', 'danger', 'dropped');
CREATE TYPE "PracticeSide" AS ENUM('person', 'other');
CREATE TYPE "TeamsContentState" AS ENUM('draft', 'ready', 'retired');
CREATE TYPE "TeamsGivenKind" AS ENUM('training', 'situation', 'language', 'task', 'meeting', 'news');
CREATE TYPE "TeamsHistoryBy" AS ENUM('person', 'tool', 'zoonk');
CREATE TYPE "TeamsImportKind" AS ENUM('people', 'proofs');
CREATE TYPE "TeamsLinkKind" AS ENUM('join', 'inspect');
CREATE TYPE "TeamsNoteKind" AS ENUM('wrong', 'question', 'feedback');
CREATE TYPE "TeamsOwnCourses" AS ENUM('everyone', 'some_groups', 'nobody');
CREATE TYPE "TeamsPointState" AS ENUM('open', 'taught', 'practiced', 'company_part', 'left_out');
CREATE TYPE "TeamsProofSource" AS ENUM('here', 'in_person', 'elsewhere', 'before_zoonk');
CREATE TYPE "TeamsProposalKind" AS ENUM('lessons', 'give', 'situation', 'path', 'reminder');
CREATE TYPE "TeamsProposalState" AS ENUM('waiting', 'approved', 'applied', 'declined', 'withdrawn');
CREATE TYPE "TeamsResult" AS ENUM('not_yet', 'passed');
CREATE TYPE "TeamsRole" AS ENUM('learns', 'writes', 'runs', 'owns');
CREATE TYPE "TeamsTextKind" AS ENUM('lesson', 'policy', 'notice', 'card');
CREATE TYPE "TeamsTopicsKind" AS ENUM('hard_lessons', 'hard_practice', 'knows', 'helped');
ALTER TYPE "BrandBillNoticeKind" ADD VALUE 'ceilingNear';
ALTER TYPE "BrandBillNoticeKind" ADD VALUE 'ceilingReached';
ALTER TYPE "BrandChargeKind" ADD VALUE 'people';
ALTER TYPE "FollowUpKind" ADD VALUE 'teams';
ALTER TYPE "FollowUpKind" ADD VALUE 'remove_files';
CREATE TABLE "exchange_rates" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"currency" varchar(3),
	"day" date,
	"rate" numeric(18,8) NOT NULL,
	CONSTRAINT "exchange_rates_pkey" PRIMARY KEY("currency","day")
);

CREATE TABLE "contract_payments" (
	"amount" bigint,
	"contract_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"due_on" date NOT NULL,
	"extra" bigint DEFAULT 0 NOT NULL,
	"file_name" text,
	"file_url" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"paid_on" date,
	"said_by_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "organization_contracts" (
	"ai_inside" boolean,
	"ai_inside_up_to" bigint,
	"asked_for" text,
	"contact_email" text,
	"contact_name" text,
	"contact_phone" text,
	"contact_role" text,
	"covered_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"currency" varchar(3),
	"ended_at" timestamp(3),
	"ended_by_id" uuid,
	"ended_why" text,
	"ends_on" date,
	"file_name" text,
	"file_url" text,
	"given_at" timestamp(3),
	"given_by_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"notes" text,
	"order_number" text,
	"organization_id" uuid,
	"pay_every_months" smallint,
	"pay_how" text,
	"people" integer,
	"price" bigint,
	"price_unit" "ContractPriceUnit" DEFAULT 'everyone'::"ContractPriceUnit" NOT NULL,
	"product" "ContractProduct" NOT NULL,
	"starts_on" date,
	"state" "ContractState" DEFAULT 'asked'::"ContractState" NOT NULL,
	"subscription_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "organization_contracts_ai_inside_check" CHECK (((ai_inside IS TRUE) = (ai_inside_up_to IS NOT NULL)))
);

CREATE TABLE "law_texts" (
	"changed_at" timestamp(3),
	"changed_words" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"read_at" timestamp(3),
	"text_hash" text,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"url" text PRIMARY KEY,
	"words" text
);

CREATE TABLE "lesson_pins" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"lesson_id" uuid,
	"until" timestamp(3) NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"version" integer,
	CONSTRAINT "lesson_pins_pkey" PRIMARY KEY("lesson_id","version")
);

CREATE TABLE "practice_lines" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_dropped" boolean DEFAULT false NOT NULL,
	"marks" jsonb,
	"mood" smallint NOT NULL,
	"organization_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"request_id" uuid,
	"run_id" uuid NOT NULL,
	"side" "PracticeSide" NOT NULL,
	"user_id" uuid NOT NULL,
	"words" text NOT NULL
);

CREATE TABLE "practice_runs" (
	"channel" "PracticeChannel" NOT NULL,
	"copied_from_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"ended_at" timestamp(3),
	"ending" "PracticeEnding",
	"hold_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"mood" smallint DEFAULT 0 NOT NULL,
	"organization_id" uuid NOT NULL,
	"page" jsonb NOT NULL,
	"result" jsonb,
	"situation_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"work_id" uuid
);

CREATE TABLE "teams_own_answers" (
	"answer" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY,
	"is_return" boolean DEFAULT false NOT NULL,
	"organization_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"score" double precision,
	"step_id" uuid NOT NULL,
	"try" smallint DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL
);

CREATE TABLE "teams_own_parts" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"done_at" timestamp(3),
	"helped" boolean,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_check" boolean DEFAULT false NOT NULL,
	"is_optional" boolean DEFAULT false NOT NULL,
	"language" varchar(10) NOT NULL,
	"last_seen_at" timestamp(3),
	"lesson_id" uuid NOT NULL,
	"lesson_version" integer,
	"organization_id" uuid NOT NULL,
	"place" jsonb,
	"position" smallint NOT NULL,
	"seconds" integer DEFAULT 0 NOT NULL,
	"text_hash" text,
	"training_id" uuid NOT NULL,
	"tries" smallint DEFAULT 0 NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	"work_id" uuid
);

CREATE TABLE "teams_saved_lessons" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"user_id" uuid NOT NULL
);

CREATE TABLE "teams_assignment_targets" (
	"assignment_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"group_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"person_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "teams_assignment_targets_one_check" CHECK ((num_nonnulls(group_id, person_id) = 1))
);

CREATE TABLE "teams_assignments" (
	"at_time" varchar(5),
	"checker_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"dated_on" date,
	"due_in_days" integer,
	"due_on" date,
	"every_months" smallint,
	"for_everyone" boolean DEFAULT false NOT NULL,
	"given_by_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsGivenKind" NOT NULL,
	"language" varchar(10),
	"news_version" integer,
	"organization_id" uuid NOT NULL,
	"path_id" uuid,
	"show_one" boolean DEFAULT false NOT NULL,
	"situation_id" uuid,
	"stopped_at" timestamp(3),
	"training_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"whoever_joins" boolean DEFAULT true NOT NULL,
	"words" text,
	CONSTRAINT "teams_assignments_dates_check" CHECK ((num_nonnulls(due_on, due_in_days) <= 1)),
	CONSTRAINT "teams_assignments_kind_check" CHECK (
CASE kind
    WHEN 'training'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'situation'::"TeamsGivenKind" THEN (situation_id IS NOT NULL)
    WHEN 'language'::"TeamsGivenKind" THEN (language IS NOT NULL)
    WHEN 'news'::"TeamsGivenKind" THEN ((training_id IS NOT NULL) AND (words IS NOT NULL) AND (news_version IS NOT NULL))
    ELSE (words IS NOT NULL)
END)
);

CREATE TABLE "teams_companies" (
	"address" text NOT NULL,
	"ai_ceiling_ended_at" timestamp(3),
	"ai_limit_micros" bigint,
	"ai_proposes" boolean DEFAULT false NOT NULL,
	"ai_sees_names" boolean DEFAULT false NOT NULL,
	"calls_on" boolean DEFAULT true NOT NULL,
	"chats_on" boolean DEFAULT true NOT NULL,
	"city" text,
	"closed_at" timestamp(3),
	"color" varchar(7),
	"country" varchar(2) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"currency" varchar(3),
	"email_domain" text,
	"files_to_remove" text[] DEFAULT '{}'::text[] NOT NULL,
	"free_course_by_id" uuid,
	"free_practice_by_id" uuid,
	"free_training_id" uuid,
	"help_on" boolean DEFAULT true NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"law_facts" jsonb DEFAULT '{}' NOT NULL,
	"notice_line" text,
	"organization_id" uuid PRIMARY KEY,
	"own_courses" "TeamsOwnCourses" DEFAULT 'everyone'::"TeamsOwnCourses" NOT NULL,
	"region" varchar(3),
	"size" integer,
	"time_zone" text NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"words_it_avoids" text[] DEFAULT '{}'::text[] NOT NULL,
	"words_it_uses" text[] DEFAULT '{}'::text[] NOT NULL,
	"work" text[] DEFAULT '{}'::text[] NOT NULL,
	"working_hours" jsonb
);

CREATE TABLE "teams_editions" (
	"behind_since" timestamp(3),
	"chapter_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"course_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"language" varchar(10) NOT NULL,
	"organization_id" uuid NOT NULL,
	"read_lesson_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"ready_at" timestamp(3),
	"training_id" uuid NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "teams_group_people" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"group_id" uuid,
	"joined_on" date NOT NULL,
	"leads" boolean DEFAULT false NOT NULL,
	"organization_id" uuid NOT NULL,
	"person_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "teams_group_people_pkey" PRIMARY KEY("group_id","person_id")
);

CREATE TABLE "teams_groups" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"has_own_courses" boolean DEFAULT false NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"name" text NOT NULL,
	"organization_id" uuid NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"working_hours" jsonb
);

CREATE TABLE "teams_history" (
	"about_id" uuid,
	"after" jsonb,
	"before" jsonb,
	"by" "TeamsHistoryBy" NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"person_id" uuid,
	"person_name" text,
	"tool_name" text,
	"what" text NOT NULL
);

CREATE TABLE "teams_imports" (
	"applied_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"doubts" jsonb,
	"file_name" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsImportKind" NOT NULL,
	"made" jsonb,
	"organization_id" uuid NOT NULL,
	"rows" jsonb,
	"undone_at" timestamp(3),
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "teams_links" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"digest" text NOT NULL,
	"ends_at" timestamp(3) NOT NULL,
	"group_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsLinkKind" NOT NULL,
	"made_by_id" uuid,
	"max_people" integer,
	"organization_id" uuid NOT NULL,
	"shows" jsonb,
	"stopped_at" timestamp(3),
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "teams_messages" (
	"about" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"day" date NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" text NOT NULL,
	"not_before" timestamp(3) NOT NULL,
	"organization_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"sent_at" timestamp(3),
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"words" text
);

CREATE TABLE "teams_notes" (
	"answer" text,
	"answer_by" date,
	"answer_seen_at" timestamp(3),
	"answered_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"from_id" uuid NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsNoteKind" NOT NULL,
	"lesson_id" uuid,
	"organization_id" uuid NOT NULL,
	"photo_url" text,
	"shows_name" boolean DEFAULT true NOT NULL,
	"step_id" uuid,
	"to_id" uuid,
	"training_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"words" text NOT NULL
);

CREATE TABLE "teams_paths" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"rows" jsonb NOT NULL,
	"title" text NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "teams_people" (
	"approved_at" timestamp(3),
	"away_from" date,
	"away_until" date,
	"buddy_id" uuid,
	"buddy_until" date,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"email" text,
	"first_day" date,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"import_id" uuid,
	"invite_digest" text,
	"invite_ends_at" timestamp(3),
	"invite_used_at" timestamp(3),
	"language" varchar(10),
	"leaves_on" date,
	"left_on" date,
	"link_id" uuid,
	"name" text NOT NULL,
	"notice_hash" text,
	"notice_read_on" date,
	"number" text,
	"organization_id" uuid NOT NULL,
	"place" text,
	"role" "TeamsRole" DEFAULT 'learns'::"TeamsRole" NOT NULL,
	"time_zone" text,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid
);

CREATE TABLE "teams_points" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"earlier_words" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"key" text NOT NULL,
	"lesson_id" uuid,
	"organization_id" uuid NOT NULL,
	"page" integer,
	"settled_by_id" uuid,
	"situation_id" uuid,
	"source_id" uuid,
	"state" "TeamsPointState" DEFAULT 'open'::"TeamsPointState" NOT NULL,
	"text_hash" text NOT NULL,
	"training_id" uuid NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"why" text,
	"words" text NOT NULL
);

CREATE TABLE "teams_proofs" (
	"card_hash" text,
	"card_id" text,
	"code" text NOT NULL,
	"confirmed_by" text,
	"corrects_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"done_on" date NOT NULL,
	"file_name" text,
	"file_url" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"import_id" uuid,
	"is_end_given" boolean DEFAULT false NOT NULL,
	"keep_until" date,
	"language" varchar(10),
	"law_fields" jsonb,
	"minimum_met" boolean,
	"organization_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"person_name" text NOT NULL,
	"person_number" text,
	"planned_minutes" integer,
	"result" "TeamsResult",
	"signature" jsonb,
	"signed_in_with" text,
	"source" "TeamsProofSource" NOT NULL,
	"started_on" date,
	"taught_at" text,
	"taught_by" text,
	"taught_on" date,
	"text_hashes" text[] DEFAULT '{}'::text[] NOT NULL,
	"title" text NOT NULL,
	"training_id" uuid,
	"training_version" integer,
	"valid_until" date,
	"why" text,
	"without_practice" boolean DEFAULT false NOT NULL,
	"work_id" uuid
);

CREATE TABLE "teams_proposals" (
	"applied_parts" integer DEFAULT 0 NOT NULL,
	"asked_by_id" uuid NOT NULL,
	"batch_id" uuid,
	"client_id" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"decided_at" timestamp(3),
	"decided_by_id" uuid,
	"digest" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsProposalKind" NOT NULL,
	"opened_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"organization_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"request_key" text NOT NULL,
	"state" "TeamsProposalState" DEFAULT 'waiting'::"TeamsProposalState" NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"why" text
);

CREATE TABLE "teams_shown_practices" (
	"answer" text,
	"answer_line" integer,
	"answer_seen_at" timestamp(3),
	"answered_at" timestamp(3),
	"assignment_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"situation_id" uuid,
	"to_id" uuid NOT NULL,
	"until" timestamp(3) NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"words" jsonb NOT NULL
);

CREATE TABLE "teams_situations" (
	"channels" "PracticeChannel"[] DEFAULT '{}'::"PracticeChannel"[] NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"edited_page" jsonb,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_open" boolean DEFAULT false NOT NULL,
	"language" varchar(10) NOT NULL,
	"organization_id" uuid NOT NULL,
	"page" jsonb NOT NULL,
	"ready_id" text,
	"state" "TeamsContentState" DEFAULT 'draft'::"TeamsContentState" NOT NULL,
	"test" jsonb,
	"tested_hash" text,
	"title" text NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "teams_stays" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"from_day" date NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"to_day" date,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "teams_stays_days_check" CHECK ((to_day >= from_day))
);

CREATE TABLE "teams_texts" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"hash" text,
	"kind" "TeamsTextKind" NOT NULL,
	"language" varchar(10) NOT NULL,
	"organization_id" uuid,
	"title" text,
	"words" text NOT NULL,
	CONSTRAINT "teams_texts_pkey" PRIMARY KEY("organization_id","hash")
);

CREATE TABLE "teams_topics" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"group_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsTopicsKind" NOT NULL,
	"organization_id" uuid NOT NULL,
	"topics" jsonb NOT NULL,
	"training_id" uuid,
	"week" date NOT NULL,
	CONSTRAINT "teams_topics_week_key" UNIQUE NULLS NOT DISTINCT("organization_id","group_id","training_id","week","kind")
);

CREATE TABLE "teams_trainings" (
	"answerer_id" uuid,
	"ask_keeper_on" date,
	"brief" jsonb,
	"card_id" text,
	"company_facts" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_open" boolean DEFAULT false NOT NULL,
	"keeper_id" uuid,
	"mark" smallint,
	"organization_id" uuid NOT NULL,
	"other_answerer_id" uuid,
	"policy_document_id" uuid,
	"policy_hash" text,
	"situation_id" uuid,
	"state" "TeamsContentState" DEFAULT 'draft'::"TeamsContentState" NOT NULL,
	"title" text NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);

CREATE TABLE "teams_works" (
	"assignment_id" uuid NOT NULL,
	"confirmed_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"done_on" date,
	"due_on" date,
	"excused_until" date,
	"excused_why" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "TeamsGivenKind" NOT NULL,
	"language" varchar(10),
	"organization_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"planned_minutes" integer,
	"practiced_on" date,
	"recorded_on" date,
	"result" "TeamsResult",
	"round" smallint DEFAULT 1 NOT NULL,
	"signature" jsonb,
	"situation_id" uuid,
	"started_on" date,
	"taught_at" text,
	"taught_by" text,
	"taught_on" date,
	"training_id" uuid,
	"training_version" integer,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "teams_works_kind_check" CHECK (
CASE kind
    WHEN 'training'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'news'::"TeamsGivenKind" THEN (training_id IS NOT NULL)
    WHEN 'situation'::"TeamsGivenKind" THEN (situation_id IS NOT NULL)
    ELSE true
END)
);

ALTER TABLE "sessions" ADD COLUMN "signed_in_with" text;
ALTER TABLE "brand_charges" ADD COLUMN "work" "BrandChargeWork";
ALTER TABLE "brand_holds" ADD COLUMN "must_start" boolean DEFAULT false NOT NULL;
ALTER TABLE "brand_periods" ADD COLUMN "currency" varchar(3);
ALTER TABLE "brand_periods" ADD COLUMN "paused_at" timestamp(3);
ALTER TABLE "brand_periods" ADD COLUMN "person_cents" integer;
ALTER TABLE "brand_periods" ADD COLUMN "resumed_at" timestamp(3);
ALTER TABLE "brand_periods" ADD COLUMN "usd_rate" numeric(18,8);
ALTER TABLE "live_call_connections" ADD COLUMN "hold_id" uuid;
ALTER TABLE "live_call_connections" ADD COLUMN "payer_organization_id" uuid;
ALTER TABLE "live_call_connections" ADD COLUMN "purpose" "LiveCallPurpose" DEFAULT 'conversation'::"LiveCallPurpose" NOT NULL;
ALTER TABLE "brand_charges" ALTER COLUMN "amount_micros" SET DATA TYPE bigint USING "amount_micros"::bigint;
CREATE UNIQUE INDEX "contract_payments_contract_id_due_on_key" ON "contract_payments" ("contract_id","due_on");
CREATE INDEX "contract_payments_open_idx" ON "contract_payments" ("due_on") WHERE (paid_on IS NULL);
CREATE INDEX "organization_contracts_asked_idx" ON "organization_contracts" ("product","created_at") WHERE (state = 'asked'::"ContractState");
CREATE INDEX "organization_contracts_organization_id_idx" ON "organization_contracts" ("organization_id");
CREATE UNIQUE INDEX "organization_contracts_subscription_id_key" ON "organization_contracts" ("subscription_id");
CREATE INDEX "law_texts_changed_idx" ON "law_texts" ("changed_at") WHERE (changed_at IS NOT NULL);
CREATE INDEX "lesson_pins_until_idx" ON "lesson_pins" ("until");
CREATE INDEX "practice_lines_created_at_idx" ON "practice_lines" ("created_at");
CREATE INDEX "practice_lines_organization_id_idx" ON "practice_lines" ("organization_id");
CREATE UNIQUE INDEX "practice_lines_run_id_position_key" ON "practice_lines" ("run_id","position");
CREATE UNIQUE INDEX "practice_lines_run_id_request_id_key" ON "practice_lines" ("run_id","request_id");
CREATE INDEX "practice_lines_user_id_organization_id_idx" ON "practice_lines" ("user_id","organization_id");
CREATE INDEX "practice_runs_copied_from_id_idx" ON "practice_runs" ("copied_from_id");
CREATE INDEX "practice_runs_open_idx" ON "practice_runs" ("created_at") WHERE (ended_at IS NULL);
CREATE INDEX "practice_runs_organization_id_idx" ON "practice_runs" ("organization_id");
CREATE INDEX "practice_runs_situation_id_idx" ON "practice_runs" ("situation_id");
CREATE INDEX "practice_runs_user_id_organization_id_created_at_idx" ON "practice_runs" ("user_id","organization_id","created_at");
CREATE INDEX "practice_runs_work_id_idx" ON "practice_runs" ("work_id");
CREATE INDEX "teams_own_answers_organization_id_idx" ON "teams_own_answers" ("organization_id");
CREATE INDEX "teams_own_answers_part_id_step_id_idx" ON "teams_own_answers" ("part_id","step_id");
CREATE INDEX "teams_own_answers_user_id_organization_id_created_at_idx" ON "teams_own_answers" ("user_id","organization_id","created_at");
CREATE UNIQUE INDEX "teams_own_parts_alone_key" ON "teams_own_parts" ("user_id","organization_id","training_id","position") WHERE (work_id IS NULL);
CREATE INDEX "teams_own_parts_lesson_id_lesson_version_idx" ON "teams_own_parts" ("lesson_id","lesson_version");
CREATE INDEX "teams_own_parts_organization_id_idx" ON "teams_own_parts" ("organization_id");
CREATE INDEX "teams_own_parts_work_id_idx" ON "teams_own_parts" ("work_id");
CREATE UNIQUE INDEX "teams_own_parts_work_key" ON "teams_own_parts" ("user_id","work_id","position") WHERE (work_id IS NOT NULL);
CREATE UNIQUE INDEX "teams_saved_lessons_key" ON "teams_saved_lessons" ("user_id","organization_id","training_id","lesson_id");
CREATE INDEX "teams_saved_lessons_organization_id_idx" ON "teams_saved_lessons" ("organization_id");
CREATE UNIQUE INDEX "teams_assignment_targets_assignment_id_group_id_key" ON "teams_assignment_targets" ("assignment_id","group_id");
CREATE UNIQUE INDEX "teams_assignment_targets_assignment_id_person_id_key" ON "teams_assignment_targets" ("assignment_id","person_id");
CREATE INDEX "teams_assignment_targets_organization_id_assignment_id_idx" ON "teams_assignment_targets" ("organization_id","assignment_id");
CREATE INDEX "teams_assignment_targets_organization_id_group_id_idx" ON "teams_assignment_targets" ("organization_id","group_id");
CREATE INDEX "teams_assignment_targets_organization_id_person_id_idx" ON "teams_assignment_targets" ("organization_id","person_id");
CREATE INDEX "teams_assignments_live_idx" ON "teams_assignments" ("organization_id","created_at") WHERE (stopped_at IS NULL);
CREATE INDEX "teams_assignments_organization_id_checker_id_idx" ON "teams_assignments" ("organization_id","checker_id");
CREATE INDEX "teams_assignments_organization_id_given_by_id_idx" ON "teams_assignments" ("organization_id","given_by_id");
CREATE UNIQUE INDEX "teams_assignments_organization_id_id_key" ON "teams_assignments" ("organization_id","id");
CREATE INDEX "teams_assignments_organization_id_path_id_idx" ON "teams_assignments" ("organization_id","path_id");
CREATE INDEX "teams_assignments_organization_id_situation_id_idx" ON "teams_assignments" ("organization_id","situation_id");
CREATE INDEX "teams_assignments_organization_id_training_id_idx" ON "teams_assignments" ("organization_id","training_id");
CREATE UNIQUE INDEX "teams_companies_address_key" ON "teams_companies" ("address");
CREATE INDEX "teams_companies_email_domain_idx" ON "teams_companies" ("email_domain");
CREATE UNIQUE INDEX "teams_companies_free_course_by_id_key" ON "teams_companies" ("free_course_by_id");
CREATE UNIQUE INDEX "teams_companies_free_practice_by_id_key" ON "teams_companies" ("free_practice_by_id");
CREATE INDEX "teams_editions_course_id_idx" ON "teams_editions" ("course_id");
CREATE INDEX "teams_editions_organization_id_training_id_idx" ON "teams_editions" ("organization_id","training_id");
CREATE UNIQUE INDEX "teams_editions_training_id_language_key" ON "teams_editions" ("training_id","language");
CREATE INDEX "teams_group_people_organization_id_group_id_idx" ON "teams_group_people" ("organization_id","group_id");
CREATE INDEX "teams_group_people_organization_id_person_id_idx" ON "teams_group_people" ("organization_id","person_id");
CREATE UNIQUE INDEX "teams_groups_organization_id_id_key" ON "teams_groups" ("organization_id","id");
CREATE UNIQUE INDEX "teams_groups_organization_id_name_key" ON "teams_groups" ("organization_id","name");
CREATE INDEX "teams_history_organization_id_about_id_idx" ON "teams_history" ("organization_id","about_id");
CREATE INDEX "teams_history_organization_id_created_at_idx" ON "teams_history" ("organization_id","created_at" DESC);
CREATE INDEX "teams_imports_organization_id_created_at_idx" ON "teams_imports" ("organization_id","created_at");
CREATE UNIQUE INDEX "teams_imports_organization_id_id_key" ON "teams_imports" ("organization_id","id");
CREATE INDEX "teams_imports_rows_kept_idx" ON "teams_imports" ("created_at") WHERE (rows IS NOT NULL);
CREATE UNIQUE INDEX "teams_links_digest_key" ON "teams_links" ("digest");
CREATE INDEX "teams_links_organization_id_group_id_idx" ON "teams_links" ("organization_id","group_id");
CREATE UNIQUE INDEX "teams_links_organization_id_id_key" ON "teams_links" ("organization_id","id");
CREATE INDEX "teams_links_organization_id_kind_idx" ON "teams_links" ("organization_id","kind");
CREATE INDEX "teams_links_organization_id_made_by_id_idx" ON "teams_links" ("organization_id","made_by_id");
CREATE INDEX "teams_messages_organization_id_person_id_idx" ON "teams_messages" ("organization_id","person_id");
CREATE INDEX "teams_messages_owed_idx" ON "teams_messages" ("not_before") WHERE (sent_at IS NULL);
CREATE UNIQUE INDEX "teams_messages_person_id_kind_about_day_key" ON "teams_messages" ("person_id","kind","about","day");
CREATE INDEX "teams_notes_organization_id_answered_at_created_at_idx" ON "teams_notes" ("organization_id","answered_at","created_at");
CREATE INDEX "teams_notes_organization_id_from_id_idx" ON "teams_notes" ("organization_id","from_id");
CREATE INDEX "teams_notes_organization_id_to_id_idx" ON "teams_notes" ("organization_id","to_id");
CREATE INDEX "teams_notes_organization_id_training_id_idx" ON "teams_notes" ("organization_id","training_id");
CREATE UNIQUE INDEX "teams_paths_organization_id_id_key" ON "teams_paths" ("organization_id","id");
CREATE UNIQUE INDEX "teams_paths_organization_id_title_key" ON "teams_paths" ("organization_id","title");
CREATE UNIQUE INDEX "teams_people_account_key" ON "teams_people" ("organization_id","user_id") WHERE (left_on IS NULL);
CREATE UNIQUE INDEX "teams_people_email_key" ON "teams_people" ("organization_id","email") WHERE (left_on IS NULL);
CREATE UNIQUE INDEX "teams_people_invite_digest_key" ON "teams_people" ("invite_digest");
CREATE UNIQUE INDEX "teams_people_number_key" ON "teams_people" ("organization_id","number") WHERE (left_on IS NULL);
CREATE INDEX "teams_people_organization_id_buddy_id_idx" ON "teams_people" ("organization_id","buddy_id");
CREATE UNIQUE INDEX "teams_people_organization_id_id_key" ON "teams_people" ("organization_id","id");
CREATE INDEX "teams_people_organization_id_import_id_idx" ON "teams_people" ("organization_id","import_id");
CREATE INDEX "teams_people_organization_id_link_id_idx" ON "teams_people" ("organization_id","link_id");
CREATE INDEX "teams_people_organization_id_name_idx" ON "teams_people" ("organization_id","name");
CREATE INDEX "teams_people_user_id_idx" ON "teams_people" ("user_id");
CREATE INDEX "teams_points_organization_id_settled_by_id_idx" ON "teams_points" ("organization_id","settled_by_id");
CREATE INDEX "teams_points_organization_id_situation_id_idx" ON "teams_points" ("organization_id","situation_id");
CREATE INDEX "teams_points_organization_id_training_id_idx" ON "teams_points" ("organization_id","training_id");
CREATE INDEX "teams_points_source_id_idx" ON "teams_points" ("source_id");
CREATE UNIQUE INDEX "teams_points_training_id_key_key" ON "teams_points" ("training_id","key");
CREATE UNIQUE INDEX "teams_proofs_code_key" ON "teams_proofs" ("code");
CREATE INDEX "teams_proofs_keep_until_idx" ON "teams_proofs" ("keep_until");
CREATE INDEX "teams_proofs_organization_id_card_id_idx" ON "teams_proofs" ("organization_id","card_id");
CREATE INDEX "teams_proofs_organization_id_corrects_id_idx" ON "teams_proofs" ("organization_id","corrects_id");
CREATE UNIQUE INDEX "teams_proofs_organization_id_id_key" ON "teams_proofs" ("organization_id","id");
CREATE INDEX "teams_proofs_organization_id_import_id_idx" ON "teams_proofs" ("organization_id","import_id");
CREATE INDEX "teams_proofs_organization_id_person_id_idx" ON "teams_proofs" ("organization_id","person_id");
CREATE INDEX "teams_proofs_organization_id_training_id_done_on_idx" ON "teams_proofs" ("organization_id","training_id","done_on");
CREATE UNIQUE INDEX "teams_proofs_work_key" ON "teams_proofs" ("work_id") WHERE (corrects_id IS NULL);
CREATE INDEX "teams_proposals_batch_id_idx" ON "teams_proposals" ("batch_id");
CREATE UNIQUE INDEX "teams_proposals_organization_id_request_key_key" ON "teams_proposals" ("organization_id","request_key");
CREATE INDEX "teams_proposals_organization_id_state_created_at_idx" ON "teams_proposals" ("organization_id","state","created_at");
CREATE INDEX "teams_shown_practices_organization_id_assignment_id_idx" ON "teams_shown_practices" ("organization_id","assignment_id");
CREATE INDEX "teams_shown_practices_organization_id_person_id_idx" ON "teams_shown_practices" ("organization_id","person_id");
CREATE INDEX "teams_shown_practices_organization_id_situation_id_idx" ON "teams_shown_practices" ("organization_id","situation_id");
CREATE INDEX "teams_shown_practices_organization_id_to_id_idx" ON "teams_shown_practices" ("organization_id","to_id");
CREATE INDEX "teams_shown_practices_until_idx" ON "teams_shown_practices" ("until");
CREATE UNIQUE INDEX "teams_situations_organization_id_id_key" ON "teams_situations" ("organization_id","id");
CREATE INDEX "teams_situations_organization_id_state_idx" ON "teams_situations" ("organization_id","state");
CREATE UNIQUE INDEX "teams_stays_open_key" ON "teams_stays" ("person_id") WHERE (to_day IS NULL);
CREATE INDEX "teams_stays_organization_id_person_id_idx" ON "teams_stays" ("organization_id","person_id");
CREATE INDEX "teams_stays_organization_id_to_day_from_day_idx" ON "teams_stays" ("organization_id","to_day","from_day");
CREATE INDEX "teams_topics_organization_id_training_id_idx" ON "teams_topics" ("organization_id","training_id");
CREATE INDEX "teams_trainings_organization_id_answerer_id_idx" ON "teams_trainings" ("organization_id","answerer_id");
CREATE UNIQUE INDEX "teams_trainings_organization_id_card_id_key" ON "teams_trainings" ("organization_id","card_id");
CREATE UNIQUE INDEX "teams_trainings_organization_id_id_key" ON "teams_trainings" ("organization_id","id");
CREATE INDEX "teams_trainings_organization_id_keeper_id_idx" ON "teams_trainings" ("organization_id","keeper_id");
CREATE INDEX "teams_trainings_organization_id_other_answerer_id_idx" ON "teams_trainings" ("organization_id","other_answerer_id");
CREATE INDEX "teams_trainings_organization_id_policy_hash_idx" ON "teams_trainings" ("organization_id","policy_hash");
CREATE INDEX "teams_trainings_organization_id_situation_id_idx" ON "teams_trainings" ("organization_id","situation_id");
CREATE UNIQUE INDEX "teams_works_assignment_id_person_id_round_key" ON "teams_works" ("assignment_id","person_id","round");
CREATE UNIQUE INDEX "teams_works_open_situation_key" ON "teams_works" ("person_id","situation_id") WHERE ((done_on IS NULL) AND (kind = 'situation'::"TeamsGivenKind"));
CREATE UNIQUE INDEX "teams_works_open_training_key" ON "teams_works" ("person_id","training_id") WHERE ((done_on IS NULL) AND (kind = 'training'::"TeamsGivenKind"));
CREATE INDEX "teams_works_organization_id_assignment_id_idx" ON "teams_works" ("organization_id","assignment_id");
CREATE INDEX "teams_works_organization_id_confirmed_by_id_idx" ON "teams_works" ("organization_id","confirmed_by_id");
CREATE INDEX "teams_works_organization_id_done_on_idx" ON "teams_works" ("organization_id","done_on");
CREATE INDEX "teams_works_organization_id_person_id_done_on_idx" ON "teams_works" ("organization_id","person_id","done_on");
CREATE INDEX "teams_works_organization_id_situation_id_idx" ON "teams_works" ("organization_id","situation_id");
CREATE INDEX "teams_works_organization_id_training_id_done_on_idx" ON "teams_works" ("organization_id","training_id","done_on");
ALTER TABLE "contract_payments" ADD CONSTRAINT "contract_payments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "organization_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "practice_lines" ADD CONSTRAINT "practice_lines_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "practice_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "practice_lines" ADD CONSTRAINT "practice_lines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "practice_runs" ADD CONSTRAINT "practice_runs_copied_from_id_fkey" FOREIGN KEY ("copied_from_id") REFERENCES "practice_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "practice_runs" ADD CONSTRAINT "practice_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_own_answers" ADD CONSTRAINT "teams_own_answers_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "teams_own_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_own_answers" ADD CONSTRAINT "teams_own_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_own_parts" ADD CONSTRAINT "teams_own_parts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_saved_lessons" ADD CONSTRAINT "teams_saved_lessons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id","assignment_id") REFERENCES "teams_assignments"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_group_id_fkey" FOREIGN KEY ("organization_id","group_id") REFERENCES "teams_groups"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_checker_id_fkey" FOREIGN KEY ("organization_id","checker_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_given_by_id_fkey" FOREIGN KEY ("organization_id","given_by_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_path_id_fkey" FOREIGN KEY ("organization_id","path_id") REFERENCES "teams_paths"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id","situation_id") REFERENCES "teams_situations"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_editions" ADD CONSTRAINT "teams_editions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_editions" ADD CONSTRAINT "teams_editions_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_group_id_fkey" FOREIGN KEY ("organization_id","group_id") REFERENCES "teams_groups"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_groups" ADD CONSTRAINT "teams_groups_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_history" ADD CONSTRAINT "teams_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_imports" ADD CONSTRAINT "teams_imports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_group_id_fkey" FOREIGN KEY ("organization_id","group_id") REFERENCES "teams_groups"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_made_by_id_fkey" FOREIGN KEY ("organization_id","made_by_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_messages" ADD CONSTRAINT "teams_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_messages" ADD CONSTRAINT "teams_messages_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_from_id_fkey" FOREIGN KEY ("organization_id","from_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_to_id_fkey" FOREIGN KEY ("organization_id","to_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_paths" ADD CONSTRAINT "teams_paths_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_buddy_id_fkey" FOREIGN KEY ("organization_id","buddy_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_import_id_fkey" FOREIGN KEY ("organization_id","import_id") REFERENCES "teams_imports"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_link_id_fkey" FOREIGN KEY ("organization_id","link_id") REFERENCES "teams_links"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_settled_by_id_fkey" FOREIGN KEY ("organization_id","settled_by_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id","situation_id") REFERENCES "teams_situations"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_proofs" ADD CONSTRAINT "teams_proofs_organization_id_corrects_id_fkey" FOREIGN KEY ("organization_id","corrects_id") REFERENCES "teams_proofs"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_proofs" ADD CONSTRAINT "teams_proofs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_proposals" ADD CONSTRAINT "teams_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id","assignment_id") REFERENCES "teams_assignments"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id","situation_id") REFERENCES "teams_situations"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_to_id_fkey" FOREIGN KEY ("organization_id","to_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_situations" ADD CONSTRAINT "teams_situations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_stays" ADD CONSTRAINT "teams_stays_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_stays" ADD CONSTRAINT "teams_stays_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_texts" ADD CONSTRAINT "teams_texts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_group_id_fkey" FOREIGN KEY ("organization_id","group_id") REFERENCES "teams_groups"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_answerer_id_fkey" FOREIGN KEY ("organization_id","answerer_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_keeper_id_fkey" FOREIGN KEY ("organization_id","keeper_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_other_answerer_id_fkey" FOREIGN KEY ("organization_id","other_answerer_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_policy_hash_fkey" FOREIGN KEY ("organization_id","policy_hash") REFERENCES "teams_texts"("organization_id","hash") ON UPDATE CASCADE;
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id","situation_id") REFERENCES "teams_situations"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id","assignment_id") REFERENCES "teams_assignments"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_confirmed_by_id_fkey" FOREIGN KEY ("organization_id","confirmed_by_id") REFERENCES "teams_people"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_person_id_fkey" FOREIGN KEY ("organization_id","person_id") REFERENCES "teams_people"("organization_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id","situation_id") REFERENCES "teams_situations"("organization_id","id") ON UPDATE CASCADE;
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_training_id_fkey" FOREIGN KEY ("organization_id","training_id") REFERENCES "teams_trainings"("organization_id","id") ON UPDATE CASCADE;

-- What a table can't say, by hand:
-- A company's tables have no key to its organization, so no query on them can reach its members' accounts. These
-- two do what the key would.
CREATE FUNCTION check_teams_company_organization() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = NEW.organization_id AND kind = 'teams') THEN
    RAISE EXCEPTION 'A Teams company needs an organization of kind teams: %', NEW.organization_id;
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER teams_company_organization BEFORE INSERT OR UPDATE OF organization_id ON teams_companies
FOR EACH ROW EXECUTE FUNCTION check_teams_company_organization();

CREATE FUNCTION delete_teams_company() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM teams_own_parts WHERE organization_id = OLD.id;
  DELETE FROM practice_runs WHERE organization_id = OLD.id;
  DELETE FROM teams_companies WHERE organization_id = OLD.id;
  RETURN NULL;
END
$$;

CREATE TRIGGER teams_company_of_deleted_organization AFTER DELETE ON organizations
FOR EACH ROW WHEN (OLD.kind = 'teams') EXECUTE FUNCTION delete_teams_company();

CREATE FUNCTION refuse_teams_kind_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'An organization is of kind teams from the start, or never: %', OLD.id;
END
$$;

CREATE TRIGGER teams_kind_stays BEFORE UPDATE OF kind ON organizations
FOR EACH ROW WHEN (OLD.kind <> NEW.kind AND 'teams' IN (OLD.kind, NEW.kind))
EXECUTE FUNCTION refuse_teams_kind_change();

-- Everything a Teams company owns is private, in each of the ways a row says it. Only a public row with a
-- company asks whose it is.
CREATE FUNCTION refuse_public_teams_content() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM organizations WHERE id = NEW.organization_id AND kind = 'teams') THEN
    RAISE EXCEPTION 'Everything a Teams company owns is private: % %', TG_TABLE_NAME, NEW.id;
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER teams_course_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON courses
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_chapter_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON library_chapters
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_lesson_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON library_lessons
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_skill_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON skills
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_source_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON sources
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_media_private BEFORE INSERT OR UPDATE OF visibility, organization_id ON media_assets
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NEW.visibility = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_item_private BEFORE INSERT OR UPDATE OF team_only, organization_id ON items
FOR EACH ROW WHEN (NEW.organization_id IS NOT NULL AND NOT NEW.team_only)
EXECUTE FUNCTION refuse_public_teams_content();

CREATE TRIGGER teams_document_private BEFORE INSERT OR UPDATE OF audience, organization_id ON brand_documents
FOR EACH ROW WHEN (NEW.audience = 'public')
EXECUTE FUNCTION refuse_public_teams_content();

-- A proof never changes. It goes once its day passed or when it had none, when it came in with a list that can
-- still be undone, or with the whole company.
CREATE FUNCTION keep_teams_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND (
    OLD.keep_until IS NULL
    OR OLD.keep_until < (now() AT TIME ZONE 'UTC')::date
    OR (OLD.import_id IS NOT NULL AND OLD.created_at > (now() AT TIME ZONE 'UTC') - INTERVAL '30 days')
    OR NOT EXISTS (SELECT 1 FROM teams_companies WHERE organization_id = OLD.organization_id)
  ) THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'A proof of training is kept as it is until %: %', OLD.keep_until, OLD.id;
END
$$;

CREATE TRIGGER teams_proof_kept BEFORE UPDATE OR DELETE ON teams_proofs
FOR EACH ROW EXECUTE FUNCTION keep_teams_proof();

-- A company's history only grows, and goes with the company.
CREATE FUNCTION keep_teams_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
    AND NOT EXISTS (SELECT 1 FROM teams_companies WHERE organization_id = OLD.organization_id)
  THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'A company''s history only grows: %', OLD.id;
END
$$;

CREATE TRIGGER teams_history_kept BEFORE UPDATE OR DELETE ON teams_history
FOR EACH ROW EXECUTE FUNCTION keep_teams_history();
