-- CreateEnum
CREATE TYPE "BrandChargeWork" AS ENUM ('new_lesson', 'call', 'chat', 'help');

-- CreateEnum
CREATE TYPE "LiveCallPurpose" AS ENUM ('conversation', 'practice');

-- CreateEnum
CREATE TYPE "PracticeChannel" AS ENUM ('phone', 'chat', 'colleague');

-- CreateEnum
CREATE TYPE "PracticeEnding" AS ENUM ('they_left', 'person_left', 'danger', 'dropped');

-- CreateEnum
CREATE TYPE "PracticeSide" AS ENUM ('person', 'other');

-- CreateEnum
CREATE TYPE "TeamsOwnCourses" AS ENUM ('everyone', 'some_groups', 'nobody');

-- CreateEnum
CREATE TYPE "TeamsRole" AS ENUM ('learns', 'writes', 'runs', 'owns');

-- CreateEnum
CREATE TYPE "TeamsLinkKind" AS ENUM ('join', 'inspect', 'left');

-- CreateEnum
CREATE TYPE "TeamsImportKind" AS ENUM ('people', 'proofs');

-- CreateEnum
CREATE TYPE "TeamsContentState" AS ENUM ('draft', 'ready', 'retired');

-- CreateEnum
CREATE TYPE "TeamsPointState" AS ENUM ('open', 'taught', 'practiced', 'company_part', 'left_out');

-- CreateEnum
CREATE TYPE "TeamsGivenKind" AS ENUM ('training', 'situation', 'language', 'task', 'meeting', 'news');

-- CreateEnum
CREATE TYPE "TeamsResult" AS ENUM ('not_yet', 'passed');

-- CreateEnum
CREATE TYPE "TeamsProofSource" AS ENUM ('here', 'in_person', 'elsewhere', 'before_zoonk');

-- CreateEnum
CREATE TYPE "TeamsTextKind" AS ENUM ('lesson', 'policy', 'notice', 'card');

-- CreateEnum
CREATE TYPE "TeamsNoteKind" AS ENUM ('wrong', 'question', 'feedback');

-- CreateEnum
CREATE TYPE "TeamsProposalKind" AS ENUM ('lessons', 'give', 'situation', 'path', 'reminder');

-- CreateEnum
CREATE TYPE "TeamsProposalState" AS ENUM ('waiting', 'approved', 'applied', 'declined', 'withdrawn');

-- CreateEnum
CREATE TYPE "TeamsTopicsKind" AS ENUM ('hard_lessons', 'hard_practice', 'knows', 'helped');

-- CreateEnum
CREATE TYPE "TeamsHistoryBy" AS ENUM ('person', 'tool', 'zoonk');

-- AlterEnum
ALTER TYPE "BrandChargeKind" ADD VALUE 'people';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ContractProduct" ADD VALUE 'teams';
ALTER TYPE "ContractProduct" ADD VALUE 'brands';

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'teams';

-- AlterTable
ALTER TABLE "brand_charges" ADD COLUMN     "work" "BrandChargeWork",
ALTER COLUMN "amount_micros" SET DATA TYPE BIGINT;

-- AlterTable
ALTER TABLE "brand_holds" ADD COLUMN     "must_start" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "brand_periods" ADD COLUMN     "currency" VARCHAR(3),
ADD COLUMN     "person_cents" INTEGER,
ADD COLUMN     "usd_rate" DECIMAL(18,8);

-- AlterTable
ALTER TABLE "live_call_connections" ADD COLUMN     "hold_id" UUID,
ADD COLUMN     "payer_organization_id" UUID,
ADD COLUMN     "purpose" "LiveCallPurpose" NOT NULL DEFAULT 'conversation';

-- AlterTable
ALTER TABLE "organization_contracts" ADD COLUMN     "ai_inside" BOOLEAN,
ADD COLUMN     "ai_inside_up_to" BIGINT;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "signed_in_with" TEXT;

-- CreateTable
CREATE TABLE "exchange_rates" (
    "currency" VARCHAR(3) NOT NULL,
    "day" DATE NOT NULL,
    "rate" DECIMAL(18,8) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("currency","day")
);

-- CreateTable
CREATE TABLE "law_texts" (
    "url" TEXT NOT NULL,
    "words" TEXT,
    "text_hash" TEXT,
    "read_at" TIMESTAMP(3),
    "failures" INTEGER NOT NULL DEFAULT 0,
    "changed_words" TEXT,
    "changed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "law_texts_pkey" PRIMARY KEY ("url")
);

-- CreateIndex
CREATE INDEX "law_texts_changed_idx" ON "law_texts"("changed_at") WHERE changed_at IS NOT NULL;

-- CreateTable
CREATE TABLE "teams_own_parts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "work_id" UUID,
    "training_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "position" SMALLINT NOT NULL,
    "lesson_id" UUID NOT NULL,
    "lesson_version" INTEGER NOT NULL,
    "is_check" BOOLEAN NOT NULL DEFAULT false,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "place" JSONB,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "last_seen_at" TIMESTAMP(3),
    "tries" SMALLINT NOT NULL DEFAULT 0,
    "done_at" TIMESTAMP(3),
    "text_hash" TEXT,
    "helped" BOOLEAN,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_own_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_own_answers" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "answer" JSONB NOT NULL,
    "score" DOUBLE PRECISION,
    "try" SMALLINT NOT NULL DEFAULT 1,
    "is_return" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_own_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_runs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "situation_id" UUID,
    "work_id" UUID,
    "hold_id" UUID,
    "channel" "PracticeChannel" NOT NULL,
    "page" JSONB NOT NULL,
    "mood" SMALLINT NOT NULL DEFAULT 0,
    "ended_at" TIMESTAMP(3),
    "ending" "PracticeEnding",
    "result" JSONB,
    "copied_from_id" UUID,
    "copied_from_line" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_lines" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "request_id" UUID,
    "side" "PracticeSide" NOT NULL,
    "words" TEXT NOT NULL,
    "mood" SMALLINT NOT NULL,
    "marks" JSONB,
    "is_dropped" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_companies" (
    "organization_id" UUID NOT NULL,
    "address" TEXT NOT NULL,
    "country" VARCHAR(2) NOT NULL,
    "region" VARCHAR(3),
    "city" TEXT,
    "time_zone" TEXT NOT NULL,
    "size" INTEGER,
    "work" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "law_facts" JSONB NOT NULL DEFAULT '{}',
    "languages" TEXT[],
    "color" VARCHAR(7),
    "words_it_uses" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "words_it_avoids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "working_hours" JSONB,
    "notice_line" TEXT,
    "own_courses" "TeamsOwnCourses" NOT NULL DEFAULT 'everyone',
    "calls_on" BOOLEAN NOT NULL DEFAULT true,
    "chats_on" BOOLEAN NOT NULL DEFAULT true,
    "help_on" BOOLEAN NOT NULL DEFAULT true,
    "ai_limit_micros" BIGINT,
    "currency" VARCHAR(3),
    "ai_proposes" BOOLEAN NOT NULL DEFAULT false,
    "ai_sees_names" BOOLEAN NOT NULL DEFAULT false,
    "free_course_by_id" UUID,
    "free_practice_by_id" UUID,
    "free_training_id" UUID,
    "email_domain" TEXT,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_companies_pkey" PRIMARY KEY ("organization_id")
);

-- CreateTable
CREATE TABLE "teams_people" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "number" TEXT,
    "language" VARCHAR(10),
    "place" TEXT,
    "time_zone" TEXT,
    "user_id" UUID,
    "role" "TeamsRole" NOT NULL DEFAULT 'learns',
    "first_day" DATE,
    "away_from" DATE,
    "away_until" DATE,
    "approved_at" TIMESTAMP(3),
    "invite_digest" TEXT,
    "invite_ends_at" TIMESTAMP(3),
    "invite_used_at" TIMESTAMP(3),
    "link_id" UUID,
    "import_id" UUID,
    "notice_hash" TEXT,
    "notice_read_on" DATE,
    "buddy_id" UUID,
    "buddy_until" DATE,
    "leaves_on" DATE,
    "left_on" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_stays" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "from_day" DATE NOT NULL,
    "to_day" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_stays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_groups" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "has_own_courses" BOOLEAN NOT NULL DEFAULT false,
    "working_hours" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_group_people" (
    "organization_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "leads" BOOLEAN NOT NULL DEFAULT false,
    "joined_on" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_group_people_pkey" PRIMARY KEY ("group_id","person_id")
);

-- CreateTable
CREATE TABLE "teams_links" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "TeamsLinkKind" NOT NULL,
    "digest" TEXT NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "stopped_at" TIMESTAMP(3),
    "max_people" INTEGER,
    "person_id" UUID,
    "group_id" UUID,
    "assignment_id" UUID,
    "made_by_id" UUID,
    "shows" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_imports" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "TeamsImportKind" NOT NULL,
    "file_name" TEXT,
    "rows" JSONB,
    "doubts" JSONB,
    "made" JSONB,
    "applied_at" TIMESTAMP(3),
    "undone_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_trainings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "state" "TeamsContentState" NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "situation_id" UUID,
    "mark" SMALLINT,
    "card_id" TEXT,
    "company_facts" JSONB,
    "policy_hash" TEXT,
    "policy_document_id" UUID,
    "brief" JSONB,
    "answerer_id" UUID,
    "other_answerer_id" UUID,
    "keeper_id" UUID,
    "ask_keeper_on" DATE,
    "is_open" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_trainings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_editions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "training_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "course_id" UUID NOT NULL,
    "chapter_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "ready_at" TIMESTAMP(3),
    "read_lesson_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "behind_since" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_editions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_points" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "training_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "words" TEXT NOT NULL,
    "earlier_words" TEXT,
    "source_id" UUID,
    "page" INTEGER,
    "text_hash" TEXT NOT NULL,
    "state" "TeamsPointState" NOT NULL DEFAULT 'open',
    "lesson_id" UUID,
    "situation_id" UUID,
    "settled_by_id" UUID,
    "why" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_paths" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "rows" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_paths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_assignments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "TeamsGivenKind" NOT NULL,
    "training_id" UUID,
    "situation_id" UUID,
    "language" VARCHAR(10),
    "words" TEXT,
    "news_version" INTEGER,
    "checker_id" UUID,
    "for_everyone" BOOLEAN NOT NULL DEFAULT false,
    "whoever_joins" BOOLEAN NOT NULL DEFAULT true,
    "due_on" DATE,
    "due_in_days" INTEGER,
    "at_time" VARCHAR(5),
    "every_months" SMALLINT,
    "show_one" BOOLEAN NOT NULL DEFAULT false,
    "path_id" UUID,
    "given_by_id" UUID,
    "stopped_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_assignment_targets" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "group_id" UUID,
    "person_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_assignment_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_works" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "kind" "TeamsGivenKind" NOT NULL,
    "round" SMALLINT NOT NULL DEFAULT 1,
    "training_id" UUID,
    "situation_id" UUID,
    "training_version" INTEGER,
    "language" VARCHAR(10),
    "due_on" DATE,
    "started_on" DATE,
    "done_on" DATE,
    "result" "TeamsResult",
    "planned_minutes" INTEGER,
    "practiced_on" DATE,
    "signature" JSONB,
    "taught_on" DATE,
    "taught_at" TEXT,
    "taught_by" TEXT,
    "confirmed_by_id" UUID,
    "excused_until" DATE,
    "excused_why" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_works_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_proofs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "source" "TeamsProofSource" NOT NULL,
    "person_id" UUID NOT NULL,
    "work_id" UUID,
    "training_id" UUID,
    "person_name" TEXT NOT NULL,
    "person_number" TEXT,
    "title" TEXT NOT NULL,
    "training_version" INTEGER,
    "card_id" TEXT,
    "card_hash" TEXT,
    "language" VARCHAR(10),
    "started_on" DATE,
    "done_on" DATE NOT NULL,
    "planned_minutes" INTEGER,
    "minimum_met" BOOLEAN,
    "result" "TeamsResult",
    "signature" JSONB,
    "signed_in_with" TEXT,
    "taught_on" DATE,
    "taught_at" TEXT,
    "taught_by" TEXT,
    "law_fields" JSONB,
    "text_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "without_practice" BOOLEAN NOT NULL DEFAULT false,
    "file_url" TEXT,
    "file_name" TEXT,
    "confirmed_by" TEXT,
    "valid_until" DATE,
    "keep_until" DATE,
    "import_id" UUID,
    "corrects_id" UUID,
    "why" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_texts" (
    "organization_id" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "kind" "TeamsTextKind" NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "title" TEXT,
    "words" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_texts_pkey" PRIMARY KEY ("organization_id","hash")
);

-- CreateTable
CREATE TABLE "teams_notes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "TeamsNoteKind" NOT NULL,
    "from_id" UUID NOT NULL,
    "shows_name" BOOLEAN NOT NULL DEFAULT true,
    "to_id" UUID,
    "training_id" UUID,
    "lesson_id" UUID,
    "step_id" UUID,
    "words" TEXT NOT NULL,
    "photo_url" TEXT,
    "answer_by" DATE,
    "answer" TEXT,
    "answered_at" TIMESTAMP(3),
    "answer_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_proposals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "TeamsProposalKind" NOT NULL,
    "state" "TeamsProposalState" NOT NULL DEFAULT 'waiting',
    "request_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "batch_id" UUID,
    "asked_by_id" UUID NOT NULL,
    "client_id" TEXT NOT NULL,
    "digest" TEXT,
    "opened_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "why" TEXT,
    "applied_parts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_situations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "state" "TeamsContentState" NOT NULL DEFAULT 'draft',
    "channels" "PracticeChannel"[],
    "page" JSONB NOT NULL,
    "test" JSONB,
    "tested_hash" TEXT,
    "ready_id" TEXT,
    "is_open" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_situations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_shown_practices" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "situation_id" UUID,
    "assignment_id" UUID,
    "to_id" UUID NOT NULL,
    "words" JSONB NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "answer" TEXT,
    "answer_line" INTEGER,
    "answered_at" TIMESTAMP(3),
    "answer_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_shown_practices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_topics" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "group_id" UUID,
    "training_id" UUID,
    "kind" "TeamsTopicsKind" NOT NULL,
    "week" DATE NOT NULL,
    "topics" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_messages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "words" TEXT,
    "not_before" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams_history" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "by" "TeamsHistoryBy" NOT NULL,
    "person_id" UUID,
    "person_name" TEXT,
    "tool_name" TEXT,
    "what" TEXT NOT NULL,
    "about_id" UUID,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teams_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "teams_own_parts_organization_id_idx" ON "teams_own_parts"("organization_id");

-- CreateIndex
CREATE INDEX "teams_own_parts_work_id_idx" ON "teams_own_parts"("work_id");

-- CreateIndex
CREATE INDEX "teams_own_parts_lesson_id_lesson_version_idx" ON "teams_own_parts"("lesson_id", "lesson_version");

-- CreateIndex
CREATE UNIQUE INDEX "teams_own_parts_work_key" ON "teams_own_parts"("user_id", "work_id", "position") WHERE (work_id IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_own_parts_alone_key" ON "teams_own_parts"("user_id", "organization_id", "training_id", "position") WHERE (work_id IS NULL);

-- CreateIndex
CREATE INDEX "teams_own_answers_part_id_step_id_idx" ON "teams_own_answers"("part_id", "step_id");

-- CreateIndex
CREATE INDEX "teams_own_answers_user_id_organization_id_created_at_idx" ON "teams_own_answers"("user_id", "organization_id", "created_at");

-- CreateIndex
CREATE INDEX "teams_own_answers_organization_id_idx" ON "teams_own_answers"("organization_id");

-- CreateIndex
CREATE INDEX "practice_runs_user_id_organization_id_created_at_idx" ON "practice_runs"("user_id", "organization_id", "created_at");

-- CreateIndex
CREATE INDEX "practice_runs_organization_id_idx" ON "practice_runs"("organization_id");

-- CreateIndex
CREATE INDEX "practice_runs_work_id_idx" ON "practice_runs"("work_id");

-- CreateIndex
CREATE INDEX "practice_runs_situation_id_idx" ON "practice_runs"("situation_id");

-- CreateIndex
CREATE INDEX "practice_runs_copied_from_id_idx" ON "practice_runs"("copied_from_id");

-- CreateIndex
CREATE INDEX "practice_runs_open_idx" ON "practice_runs"("created_at") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE INDEX "practice_lines_user_id_organization_id_idx" ON "practice_lines"("user_id", "organization_id");

-- CreateIndex
CREATE INDEX "practice_lines_organization_id_idx" ON "practice_lines"("organization_id");

-- CreateIndex
CREATE INDEX "practice_lines_created_at_idx" ON "practice_lines"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "practice_lines_run_id_position_key" ON "practice_lines"("run_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "practice_lines_run_id_request_id_key" ON "practice_lines"("run_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_companies_address_key" ON "teams_companies"("address");

-- CreateIndex
CREATE UNIQUE INDEX "teams_companies_free_course_by_id_key" ON "teams_companies"("free_course_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_companies_free_practice_by_id_key" ON "teams_companies"("free_practice_by_id");

-- CreateIndex
CREATE INDEX "teams_companies_email_domain_idx" ON "teams_companies"("email_domain");

-- CreateIndex
CREATE UNIQUE INDEX "teams_people_invite_digest_key" ON "teams_people"("invite_digest");

-- CreateIndex
CREATE INDEX "teams_people_user_id_idx" ON "teams_people"("user_id");

-- CreateIndex
CREATE INDEX "teams_people_organization_id_name_idx" ON "teams_people"("organization_id", "name");

-- CreateIndex
CREATE INDEX "teams_people_organization_id_link_id_idx" ON "teams_people"("organization_id", "link_id");

-- CreateIndex
CREATE INDEX "teams_people_organization_id_import_id_idx" ON "teams_people"("organization_id", "import_id");

-- CreateIndex
CREATE INDEX "teams_people_organization_id_buddy_id_idx" ON "teams_people"("organization_id", "buddy_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_people_organization_id_id_key" ON "teams_people"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_people_account_key" ON "teams_people"("organization_id", "user_id") WHERE (left_on IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_people_email_key" ON "teams_people"("organization_id", "email") WHERE (left_on IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_people_number_key" ON "teams_people"("organization_id", "number") WHERE (left_on IS NULL);

-- CreateIndex
CREATE INDEX "teams_stays_organization_id_person_id_idx" ON "teams_stays"("organization_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_stays_organization_id_to_day_from_day_idx" ON "teams_stays"("organization_id", "to_day", "from_day");

-- CreateIndex
CREATE UNIQUE INDEX "teams_stays_open_key" ON "teams_stays"("person_id") WHERE (to_day IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_groups_organization_id_id_key" ON "teams_groups"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_groups_organization_id_name_key" ON "teams_groups"("organization_id", "name");

-- CreateIndex
CREATE INDEX "teams_group_people_organization_id_group_id_idx" ON "teams_group_people"("organization_id", "group_id");

-- CreateIndex
CREATE INDEX "teams_group_people_organization_id_person_id_idx" ON "teams_group_people"("organization_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_links_digest_key" ON "teams_links"("digest");

-- CreateIndex
CREATE INDEX "teams_links_organization_id_kind_idx" ON "teams_links"("organization_id", "kind");

-- CreateIndex
CREATE INDEX "teams_links_organization_id_person_id_idx" ON "teams_links"("organization_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_links_organization_id_group_id_idx" ON "teams_links"("organization_id", "group_id");

-- CreateIndex
CREATE INDEX "teams_links_organization_id_assignment_id_idx" ON "teams_links"("organization_id", "assignment_id");

-- CreateIndex
CREATE INDEX "teams_links_organization_id_made_by_id_idx" ON "teams_links"("organization_id", "made_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_links_organization_id_id_key" ON "teams_links"("organization_id", "id");

-- CreateIndex
CREATE INDEX "teams_imports_organization_id_created_at_idx" ON "teams_imports"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "teams_imports_rows_kept_idx" ON "teams_imports"("created_at") WHERE (rows IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_imports_organization_id_id_key" ON "teams_imports"("organization_id", "id");

-- CreateIndex
CREATE INDEX "teams_trainings_organization_id_situation_id_idx" ON "teams_trainings"("organization_id", "situation_id");

-- CreateIndex
CREATE INDEX "teams_trainings_organization_id_policy_hash_idx" ON "teams_trainings"("organization_id", "policy_hash");

-- CreateIndex
CREATE INDEX "teams_trainings_organization_id_answerer_id_idx" ON "teams_trainings"("organization_id", "answerer_id");

-- CreateIndex
CREATE INDEX "teams_trainings_organization_id_other_answerer_id_idx" ON "teams_trainings"("organization_id", "other_answerer_id");

-- CreateIndex
CREATE INDEX "teams_trainings_organization_id_keeper_id_idx" ON "teams_trainings"("organization_id", "keeper_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_trainings_organization_id_id_key" ON "teams_trainings"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_trainings_organization_id_card_id_key" ON "teams_trainings"("organization_id", "card_id");

-- CreateIndex
CREATE INDEX "teams_editions_organization_id_training_id_idx" ON "teams_editions"("organization_id", "training_id");

-- CreateIndex
CREATE INDEX "teams_editions_course_id_idx" ON "teams_editions"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_editions_training_id_language_key" ON "teams_editions"("training_id", "language");

-- CreateIndex
CREATE INDEX "teams_points_organization_id_training_id_idx" ON "teams_points"("organization_id", "training_id");

-- CreateIndex
CREATE INDEX "teams_points_organization_id_situation_id_idx" ON "teams_points"("organization_id", "situation_id");

-- CreateIndex
CREATE INDEX "teams_points_organization_id_settled_by_id_idx" ON "teams_points"("organization_id", "settled_by_id");

-- CreateIndex
CREATE INDEX "teams_points_source_id_idx" ON "teams_points"("source_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_points_training_id_key_key" ON "teams_points"("training_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "teams_paths_organization_id_id_key" ON "teams_paths"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_paths_organization_id_title_key" ON "teams_paths"("organization_id", "title");

-- CreateIndex
CREATE INDEX "teams_assignments_live_idx" ON "teams_assignments"("organization_id", "created_at") WHERE (stopped_at IS NULL);

-- CreateIndex
CREATE INDEX "teams_assignments_organization_id_training_id_idx" ON "teams_assignments"("organization_id", "training_id");

-- CreateIndex
CREATE INDEX "teams_assignments_organization_id_situation_id_idx" ON "teams_assignments"("organization_id", "situation_id");

-- CreateIndex
CREATE INDEX "teams_assignments_organization_id_checker_id_idx" ON "teams_assignments"("organization_id", "checker_id");

-- CreateIndex
CREATE INDEX "teams_assignments_organization_id_path_id_idx" ON "teams_assignments"("organization_id", "path_id");

-- CreateIndex
CREATE INDEX "teams_assignments_organization_id_given_by_id_idx" ON "teams_assignments"("organization_id", "given_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_assignments_organization_id_id_key" ON "teams_assignments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "teams_assignment_targets_organization_id_assignment_id_idx" ON "teams_assignment_targets"("organization_id", "assignment_id");

-- CreateIndex
CREATE INDEX "teams_assignment_targets_organization_id_group_id_idx" ON "teams_assignment_targets"("organization_id", "group_id");

-- CreateIndex
CREATE INDEX "teams_assignment_targets_organization_id_person_id_idx" ON "teams_assignment_targets"("organization_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_assignment_targets_assignment_id_group_id_key" ON "teams_assignment_targets"("assignment_id", "group_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_assignment_targets_assignment_id_person_id_key" ON "teams_assignment_targets"("assignment_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_person_id_done_on_idx" ON "teams_works"("organization_id", "person_id", "done_on");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_assignment_id_idx" ON "teams_works"("organization_id", "assignment_id");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_training_id_done_on_idx" ON "teams_works"("organization_id", "training_id", "done_on");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_situation_id_idx" ON "teams_works"("organization_id", "situation_id");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_confirmed_by_id_idx" ON "teams_works"("organization_id", "confirmed_by_id");

-- CreateIndex
CREATE INDEX "teams_works_organization_id_done_on_idx" ON "teams_works"("organization_id", "done_on");

-- CreateIndex
CREATE UNIQUE INDEX "teams_works_assignment_id_person_id_round_key" ON "teams_works"("assignment_id", "person_id", "round");

-- CreateIndex
CREATE UNIQUE INDEX "teams_works_open_training_key" ON "teams_works"("person_id", "training_id") WHERE (done_on IS NULL AND kind = 'training');

-- CreateIndex
CREATE UNIQUE INDEX "teams_works_open_situation_key" ON "teams_works"("person_id", "situation_id") WHERE (done_on IS NULL AND kind = 'situation');

-- CreateIndex
CREATE UNIQUE INDEX "teams_proofs_code_key" ON "teams_proofs"("code");

-- CreateIndex
CREATE INDEX "teams_proofs_organization_id_person_id_idx" ON "teams_proofs"("organization_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_proofs_organization_id_training_id_done_on_idx" ON "teams_proofs"("organization_id", "training_id", "done_on");

-- CreateIndex
CREATE INDEX "teams_proofs_organization_id_card_id_idx" ON "teams_proofs"("organization_id", "card_id");

-- CreateIndex
CREATE INDEX "teams_proofs_organization_id_import_id_idx" ON "teams_proofs"("organization_id", "import_id");

-- CreateIndex
CREATE INDEX "teams_proofs_organization_id_corrects_id_idx" ON "teams_proofs"("organization_id", "corrects_id");

-- CreateIndex
CREATE INDEX "teams_proofs_keep_until_idx" ON "teams_proofs"("keep_until");

-- CreateIndex
CREATE UNIQUE INDEX "teams_proofs_organization_id_id_key" ON "teams_proofs"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_proofs_work_key" ON "teams_proofs"("work_id") WHERE (corrects_id IS NULL);

-- CreateIndex
CREATE INDEX "teams_notes_organization_id_answered_at_created_at_idx" ON "teams_notes"("organization_id", "answered_at", "created_at");

-- CreateIndex
CREATE INDEX "teams_notes_organization_id_from_id_idx" ON "teams_notes"("organization_id", "from_id");

-- CreateIndex
CREATE INDEX "teams_notes_organization_id_to_id_idx" ON "teams_notes"("organization_id", "to_id");

-- CreateIndex
CREATE INDEX "teams_notes_organization_id_training_id_idx" ON "teams_notes"("organization_id", "training_id");

-- CreateIndex
CREATE INDEX "teams_proposals_organization_id_state_created_at_idx" ON "teams_proposals"("organization_id", "state", "created_at");

-- CreateIndex
CREATE INDEX "teams_proposals_batch_id_idx" ON "teams_proposals"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_proposals_organization_id_request_key_key" ON "teams_proposals"("organization_id", "request_key");

-- CreateIndex
CREATE INDEX "teams_situations_organization_id_state_idx" ON "teams_situations"("organization_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "teams_situations_organization_id_id_key" ON "teams_situations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "teams_shown_practices_organization_id_person_id_idx" ON "teams_shown_practices"("organization_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_shown_practices_organization_id_to_id_idx" ON "teams_shown_practices"("organization_id", "to_id");

-- CreateIndex
CREATE INDEX "teams_shown_practices_organization_id_situation_id_idx" ON "teams_shown_practices"("organization_id", "situation_id");

-- CreateIndex
CREATE INDEX "teams_shown_practices_organization_id_assignment_id_idx" ON "teams_shown_practices"("organization_id", "assignment_id");

-- CreateIndex
CREATE INDEX "teams_shown_practices_until_idx" ON "teams_shown_practices"("until");

-- CreateIndex
CREATE INDEX "teams_topics_organization_id_training_id_idx" ON "teams_topics"("organization_id", "training_id");

-- CreateIndex
-- A training's topics have no group and a group's may have no training: two empty sides are the same one.
CREATE UNIQUE INDEX "teams_topics_week_key" ON "teams_topics"("organization_id", "group_id", "training_id", "week", "kind") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "teams_messages_organization_id_person_id_idx" ON "teams_messages"("organization_id", "person_id");

-- CreateIndex
CREATE INDEX "teams_messages_owed_idx" ON "teams_messages"("not_before") WHERE (sent_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "teams_messages_person_id_kind_about_day_key" ON "teams_messages"("person_id", "kind", "about", "day");

-- CreateIndex
CREATE INDEX "teams_history_organization_id_created_at_idx" ON "teams_history"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "teams_history_organization_id_about_id_idx" ON "teams_history"("organization_id", "about_id");

-- AddForeignKey
ALTER TABLE "teams_own_parts" ADD CONSTRAINT "teams_own_parts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_own_answers" ADD CONSTRAINT "teams_own_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_own_answers" ADD CONSTRAINT "teams_own_answers_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "teams_own_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_runs" ADD CONSTRAINT "practice_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_runs" ADD CONSTRAINT "practice_runs_copied_from_id_fkey" FOREIGN KEY ("copied_from_id") REFERENCES "practice_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_lines" ADD CONSTRAINT "practice_lines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_lines" ADD CONSTRAINT "practice_lines_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "practice_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_link_id_fkey" FOREIGN KEY ("organization_id", "link_id") REFERENCES "teams_links"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_import_id_fkey" FOREIGN KEY ("organization_id", "import_id") REFERENCES "teams_imports"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_people" ADD CONSTRAINT "teams_people_organization_id_buddy_id_fkey" FOREIGN KEY ("organization_id", "buddy_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_stays" ADD CONSTRAINT "teams_stays_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_stays" ADD CONSTRAINT "teams_stays_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_groups" ADD CONSTRAINT "teams_groups_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_group_id_fkey" FOREIGN KEY ("organization_id", "group_id") REFERENCES "teams_groups"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_group_people" ADD CONSTRAINT "teams_group_people_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_group_id_fkey" FOREIGN KEY ("organization_id", "group_id") REFERENCES "teams_groups"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id", "assignment_id") REFERENCES "teams_assignments"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_links" ADD CONSTRAINT "teams_links_organization_id_made_by_id_fkey" FOREIGN KEY ("organization_id", "made_by_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_imports" ADD CONSTRAINT "teams_imports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id", "situation_id") REFERENCES "teams_situations"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_policy_hash_fkey" FOREIGN KEY ("organization_id", "policy_hash") REFERENCES "teams_texts"("organization_id", "hash") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_answerer_id_fkey" FOREIGN KEY ("organization_id", "answerer_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_other_answerer_id_fkey" FOREIGN KEY ("organization_id", "other_answerer_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_organization_id_keeper_id_fkey" FOREIGN KEY ("organization_id", "keeper_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_editions" ADD CONSTRAINT "teams_editions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_editions" ADD CONSTRAINT "teams_editions_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id", "situation_id") REFERENCES "teams_situations"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_points" ADD CONSTRAINT "teams_points_organization_id_settled_by_id_fkey" FOREIGN KEY ("organization_id", "settled_by_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_paths" ADD CONSTRAINT "teams_paths_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id", "situation_id") REFERENCES "teams_situations"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_checker_id_fkey" FOREIGN KEY ("organization_id", "checker_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_path_id_fkey" FOREIGN KEY ("organization_id", "path_id") REFERENCES "teams_paths"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignments" ADD CONSTRAINT "teams_assignments_organization_id_given_by_id_fkey" FOREIGN KEY ("organization_id", "given_by_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id", "assignment_id") REFERENCES "teams_assignments"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_group_id_fkey" FOREIGN KEY ("organization_id", "group_id") REFERENCES "teams_groups"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_assignment_targets" ADD CONSTRAINT "teams_assignment_targets_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id", "assignment_id") REFERENCES "teams_assignments"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id", "situation_id") REFERENCES "teams_situations"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_works" ADD CONSTRAINT "teams_works_organization_id_confirmed_by_id_fkey" FOREIGN KEY ("organization_id", "confirmed_by_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_proofs" ADD CONSTRAINT "teams_proofs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_proofs" ADD CONSTRAINT "teams_proofs_organization_id_corrects_id_fkey" FOREIGN KEY ("organization_id", "corrects_id") REFERENCES "teams_proofs"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_texts" ADD CONSTRAINT "teams_texts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_from_id_fkey" FOREIGN KEY ("organization_id", "from_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_to_id_fkey" FOREIGN KEY ("organization_id", "to_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_notes" ADD CONSTRAINT "teams_notes_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_proposals" ADD CONSTRAINT "teams_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_situations" ADD CONSTRAINT "teams_situations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_situation_id_fkey" FOREIGN KEY ("organization_id", "situation_id") REFERENCES "teams_situations"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_assignment_id_fkey" FOREIGN KEY ("organization_id", "assignment_id") REFERENCES "teams_assignments"("organization_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_shown_practices" ADD CONSTRAINT "teams_shown_practices_organization_id_to_id_fkey" FOREIGN KEY ("organization_id", "to_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_group_id_fkey" FOREIGN KEY ("organization_id", "group_id") REFERENCES "teams_groups"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_topics" ADD CONSTRAINT "teams_topics_organization_id_training_id_fkey" FOREIGN KEY ("organization_id", "training_id") REFERENCES "teams_trainings"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_messages" ADD CONSTRAINT "teams_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_messages" ADD CONSTRAINT "teams_messages_organization_id_person_id_fkey" FOREIGN KEY ("organization_id", "person_id") REFERENCES "teams_people"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams_history" ADD CONSTRAINT "teams_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "teams_companies"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What a row must say, whoever writes it.
ALTER TABLE organization_contracts ADD CONSTRAINT organization_contracts_ai_inside_check
CHECK ((ai_inside IS TRUE) = (ai_inside_up_to IS NOT NULL));

ALTER TABLE teams_stays ADD CONSTRAINT teams_stays_days_check CHECK (to_day >= from_day);

ALTER TABLE teams_assignment_targets ADD CONSTRAINT teams_assignment_targets_one_check
CHECK (num_nonnulls(group_id, person_id) = 1);

ALTER TABLE teams_assignments ADD CONSTRAINT teams_assignments_dates_check
CHECK (num_nonnulls(due_on, due_in_days) <= 1);

ALTER TABLE teams_assignments ADD CONSTRAINT teams_assignments_kind_check CHECK (
  CASE kind
    WHEN 'training' THEN training_id IS NOT NULL
    WHEN 'situation' THEN situation_id IS NOT NULL
    WHEN 'language' THEN language IS NOT NULL
    WHEN 'news' THEN training_id IS NOT NULL AND words IS NOT NULL AND news_version IS NOT NULL
    ELSE words IS NOT NULL
  END
);

ALTER TABLE teams_works ADD CONSTRAINT teams_works_kind_check CHECK (
  CASE kind
    WHEN 'training' THEN training_id IS NOT NULL
    WHEN 'news' THEN training_id IS NOT NULL
    WHEN 'situation' THEN situation_id IS NOT NULL
    ELSE true
  END
);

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
