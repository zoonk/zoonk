-- Finds a school in an official list by any part of its name.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "ContentStage" AS ENUM ('children', 'youngTeens');

-- CreateEnum
CREATE TYPE "SchoolKind" AS ENUM ('school', 'network', 'solo');

-- CreateEnum
CREATE TYPE "SchoolSide" AS ENUM ('school', 'network');

-- CreateEnum
CREATE TYPE "SchoolKeyKind" AS ENUM ('classCode', 'card', 'pictures', 'invitation');

-- CreateEnum
CREATE TYPE "SchoolSessionKind" AS ENUM ('student', 'family');

-- CreateEnum
CREATE TYPE "SchoolContractState" AS ENUM ('asked', 'agreed', 'declined', 'ended');

-- CreateEnum
CREATE TYPE "SchoolReach" AS ENUM ('school', 'network', 'schoolClass', 'classSubject', 'student');

-- CreateEnum
CREATE TYPE "ContactChannel" AS ENUM ('email', 'text', 'whatsapp', 'call');

-- CreateEnum
CREATE TYPE "PersonNoteArea" AS ENUM ('notes', 'health', 'support');

-- CreateEnum
CREATE TYPE "SchoolImportState" AS ENUM ('reading', 'asking', 'saved', 'undone');

-- CreateEnum
CREATE TYPE "SchoolYearState" AS ENUM ('draft', 'open', 'closed');

-- CreateEnum
CREATE TYPE "EnrollmentKind" AS ENUM ('main', 'extra');

-- CreateEnum
CREATE TYPE "ClassSessionState" AS ENUM ('planned', 'taught', 'skipped');

-- CreateEnum
CREATE TYPE "AssignmentKind" AS ENUM ('lesson', 'practice', 'quickCheck', 'test', 'writing', 'readAloud', 'file');

-- CreateEnum
CREATE TYPE "WorkState" AS ENUM ('started', 'handedIn', 'finished');

-- CreateEnum
CREATE TYPE "AnswerVia" AS ENUM ('screen', 'sheet', 'card', 'tap');

-- CreateEnum
CREATE TYPE "AnswerVerdict" AS ENUM ('right', 'wrong', 'waiting', 'notAnAnswer');

-- CreateEnum
CREATE TYPE "AttendanceMeaning" AS ENUM ('excused', 'late', 'notExpected', 'present', 'unexcused');

-- CreateEnum
CREATE TYPE "AbsenceState" AS ENUM ('announced', 'asked', 'explained', 'alarm', 'closed');

-- CreateEnum
CREATE TYPE "DeliveryState" AS ENUM ('waiting', 'sending', 'sent', 'unreached', 'stopped');

-- CreateEnum
CREATE TYPE "ReceiptOutcome" AS ENUM ('done', 'refused', 'held');

-- CreateEnum
CREATE TYPE "SchoolAction" AS ENUM ('see', 'change');

-- CreateEnum
CREATE TYPE "CurriculumTextUse" AS ENUM ('ownWords', 'show', 'thisSchool');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "curriculum_id" UUID,
ADD COLUMN     "grade_key" TEXT,
ADD COLUMN     "stage" "ContentStage",
ADD COLUMN     "subject_key" TEXT;

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "stage" "ContentStage";

-- AlterTable
ALTER TABLE "library_lessons" ADD COLUMN     "stage" "ContentStage";

-- CreateTable
CREATE TABLE "official_schools" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "authority" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "search_name" TEXT NOT NULL,
    "place" VARCHAR(6) NOT NULL,
    "town" TEXT,
    "stages" TEXT[],
    "is_public" BOOLEAN,
    "email" TEXT,
    "phone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "official_schools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schools" (
    "id" UUID NOT NULL,
    "kind" "SchoolKind" NOT NULL DEFAULT 'school',
    "parent_id" UUID,
    "asked_parent_id" UUID,
    "asked_parent_by" "SchoolSide",
    "name" TEXT NOT NULL,
    "crest_url" TEXT,
    "color" VARCHAR(7),
    "place" VARCHAR(6) NOT NULL,
    "official_school_id" UUID,
    "official_number" TEXT,
    "is_public" BOOLEAN,
    "time_zone" TEXT NOT NULL,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "confirmed_at" TIMESTAMP(3),
    "monthly_use" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_agreements" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "version" TEXT NOT NULL,
    "accepted_at" TIMESTAMP(3) NOT NULL,
    "accepted_by_id" UUID NOT NULL,
    "accepted_by_name" TEXT NOT NULL,
    "accepted_as" TEXT NOT NULL,
    "checked_at" TIMESTAMP(3),
    "refused_at" TIMESTAMP(3),
    "checked_by_id" UUID,
    "check_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_logins" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "user_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_logins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_keys" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "kind" "SchoolKeyKind" NOT NULL,
    "digest" TEXT NOT NULL,
    "class_id" UUID,
    "enrollment_id" UUID,
    "person_id" UUID,
    "offers" JSONB,
    "wrong_tries" SMALLINT NOT NULL DEFAULT 0,
    "stopped_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_sessions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "token_digest" TEXT NOT NULL,
    "kind" "SchoolSessionKind" NOT NULL,
    "person_id" UUID NOT NULL,
    "key_id" UUID,
    "contact_id" UUID,
    "delivery_id" UUID,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_dues" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "kind" TEXT NOT NULL,
    "row_id" UUID NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "tries" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_dues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_pins" (
    "lesson_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesson_pins_pkey" PRIMARY KEY ("lesson_id","version")
);

-- CreateTable
CREATE TABLE "school_contracts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "state" "SchoolContractState" NOT NULL DEFAULT 'asked',
    "school_id" UUID,
    "covered_school_ids" UUID[],
    "asked_for" TEXT,
    "contact_name" TEXT,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "students" INTEGER,
    "price" BIGINT,
    "currency" VARCHAR(3),
    "starts_on" DATE,
    "ends_on" DATE,
    "pay_how" TEXT,
    "order_number" TEXT,
    "file_url" TEXT,
    "notes" TEXT,
    "subscription_id" UUID,
    "given_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_payments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "contract_id" UUID NOT NULL,
    "due_on" DATE NOT NULL,
    "amount" BIGINT NOT NULL,
    "paid_on" DATE,
    "said_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_people" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "given_name" TEXT NOT NULL,
    "family_name" TEXT,
    "called_name" TEXT,
    "search_name" TEXT NOT NULL,
    "birth_date" DATE,
    "languages" TEXT[],
    "photo_url" TEXT,
    "official_numbers" TEXT,
    "official_number_digest" TEXT,
    "merged_into_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_roles" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "reach" "SchoolReach" NOT NULL,
    "class_id" UUID,
    "class_subject_id" UUID,
    "student_id" UUID,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardians" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "child_id" UUID NOT NULL,
    "adult_id" UUID NOT NULL,
    "relation" TEXT NOT NULL,
    "may_see" BOOLEAN NOT NULL DEFAULT false,
    "may_pick_up" BOOLEAN NOT NULL DEFAULT false,
    "gets_messages" BOOLEAN NOT NULL DEFAULT false,
    "asked" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "channel" "ContactChannel" NOT NULL,
    "address" TEXT NOT NULL,
    "language" VARCHAR(10),
    "verified_at" TIMESTAMP(3),
    "agreed_at" TIMESTAMP(3),
    "agreed_how" JSONB,
    "stopped_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_consents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "answer" BOOLEAN NOT NULL,
    "answered_at" TIMESTAMP(3) NOT NULL,
    "answered_by_id" UUID,
    "answered_by" TEXT NOT NULL,
    "proof" JSONB NOT NULL,
    "withdrawn_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_notes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "area" "PersonNoteArea" NOT NULL,
    "kind" TEXT NOT NULL,
    "words" TEXT,
    "happened_on" DATE NOT NULL,
    "written_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "person_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_imports" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "state" "SchoolImportState" NOT NULL DEFAULT 'reading',
    "file_name" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "made" JSONB,
    "started_by_id" UUID,
    "saved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_years" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "state" "SchoolYearState" NOT NULL DEFAULT 'draft',
    "rules" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_classes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "grade_keys" TEXT[],
    "shift" TEXT,
    "room" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_subjects" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "subject_key" TEXT NOT NULL,
    "meets" JSONB NOT NULL DEFAULT '[]',
    "grades" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "grade_key" TEXT NOT NULL,
    "number" SMALLINT,
    "kind" "EnrollmentKind" NOT NULL DEFAULT 'main',
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "why_ended" TEXT,
    "brought" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_sessions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_subject_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "slot" SMALLINT NOT NULL DEFAULT 1,
    "grade_key" TEXT,
    "state" "ClassSessionState" NOT NULL DEFAULT 'planned',
    "plan_id" UUID,
    "own_plan" JSONB,
    "taught_item_ids" UUID[],
    "note" TEXT,
    "review" JSONB,
    "open_until" TIMESTAMP(3),
    "board" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "class_subject_id" UUID NOT NULL,
    "kind" "AssignmentKind" NOT NULL,
    "title" TEXT,
    "lesson_id" UUID,
    "lesson_version" INTEGER,
    "content" JSONB,
    "given_by_id" UUID,
    "enrollment_ids" UUID[],
    "opens_at" TIMESTAMP(3),
    "due_at" TIMESTAMP(3),
    "rules" JSONB NOT NULL DEFAULT '{}',
    "results_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "works" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "try" SMALLINT NOT NULL DEFAULT 1,
    "state" "WorkState" NOT NULL DEFAULT 'started',
    "place" JSONB,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "variant" VARCHAR(1),
    "file_urls" TEXT[],
    "words" TEXT,
    "conversation" TEXT,
    "first_read" JSONB,
    "decision" JSONB,
    "reply" TEXT,
    "sent_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "works_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_answers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "assignment_id" UUID NOT NULL,
    "work_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "skill_id" UUID,
    "question_key" TEXT NOT NULL,
    "round" SMALLINT NOT NULL DEFAULT 1,
    "question" JSONB NOT NULL,
    "answer" JSONB,
    "words" TEXT,
    "via" "AnswerVia" NOT NULL,
    "verdict" "AnswerVerdict" NOT NULL,
    "points" DOUBLE PRECISION,
    "marked_by_id" UUID,
    "submission_id" UUID NOT NULL,
    "answered_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "masteries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "state" "MasteryState" NOT NULL DEFAULT 'new',
    "stability" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "difficulty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3),
    "last_reviewed_at" TIMESTAMP(3),
    "reps" INTEGER NOT NULL DEFAULT 0,
    "lapses" INTEGER NOT NULL DEFAULT 0,
    "recall_days" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "masteries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_rolls" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "slot" SMALLINT NOT NULL DEFAULT 1,
    "class_subject_id" UUID,
    "expected" UUID[],
    "revision" INTEGER NOT NULL DEFAULT 1,
    "taken_by_id" UUID,
    "taken_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_rolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_marks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "roll_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "meaning" "AttendanceMeaning" NOT NULL,
    "code" TEXT NOT NULL,
    "minutes" SMALLINT,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "absences" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "state" "AbsenceState" NOT NULL,
    "reason" TEXT,
    "words" TEXT,
    "story" JSONB NOT NULL DEFAULT '[]',
    "alarmed_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "absences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mark_columns" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "class_subject_id" UUID NOT NULL,
    "term_key" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "assignment_id" UUID,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "is_recovery" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mark_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "column_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "number" DOUBLE PRECISION,
    "level" TEXT,
    "is_excused" BOOLEAN NOT NULL DEFAULT false,
    "changed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "term_results" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "class_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "class_subject_id" UUID,
    "term_key" TEXT,
    "calculated" JSONB,
    "decided" JSONB,
    "why" TEXT,
    "present" TEXT[],
    "comment_draft" TEXT,
    "comment" TEXT,
    "closed_at" TIMESTAMP(3),
    "student_sees_at" TIMESTAMP(3),
    "family_sees_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "term_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "concerns" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "why" TEXT NOT NULL,
    "seen" JSONB NOT NULL,
    "next_step" TEXT,
    "owner_id" UUID,
    "look_again_on" DATE,
    "helped" BOOLEAN,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "concerns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_messages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "sender_id" UUID,
    "words" TEXT NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "translations" JSONB NOT NULL DEFAULT '{}',
    "voice" JSONB NOT NULL DEFAULT '{}',
    "about_id" UUID,
    "absence_id" UUID,
    "asks" JSONB,
    "thread_id" UUID,
    "is_urgent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_deliveries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "message_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "state" "DeliveryState" NOT NULL DEFAULT 'waiting',
    "tries" JSONB NOT NULL DEFAULT '[]',
    "opened_at" TIMESTAMP(3),
    "answer" JSONB,
    "answered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_slots" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "teacher_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "how" TEXT NOT NULL,
    "taken_by_id" UUID,
    "child_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_receipts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "person_id" UUID NOT NULL,
    "key" UUID NOT NULL,
    "capability" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "outcome" "ReceiptOutcome" NOT NULL,
    "output" JSONB,
    "asked" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_history" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "actor_id" UUID,
    "actor_name" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "action" "SchoolAction" NOT NULL,
    "person_id" UUID,
    "class_id" UUID,
    "target_id" UUID NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_frameworks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "publisher_id" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "place" VARCHAR(6),
    "language" VARCHAR(10) NOT NULL,
    "source" TEXT,
    "license" TEXT,
    "credit" TEXT,
    "text_use" "CurriculumTextUse" NOT NULL,
    "valid_from" DATE,
    "valid_to" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_frameworks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_items" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "framework_id" UUID NOT NULL,
    "publisher_id" TEXT NOT NULL,
    "code" TEXT,
    "other_codes" TEXT[],
    "text" TEXT NOT NULL,
    "short_title" TEXT,
    "kind" TEXT NOT NULL,
    "parent_id" UUID,
    "position" INTEGER NOT NULL,
    "grade_keys" TEXT[],
    "subject_keys" TEXT[],
    "is_teachable" BOOLEAN NOT NULL,
    "replaced_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_item_skills" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "item_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "share" DOUBLE PRECISION NOT NULL,
    "linked_by" TEXT NOT NULL,
    "checked_by" TEXT,
    "checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_item_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_item_lessons" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "item_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "part" TEXT,
    "checked_by" TEXT,
    "checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_item_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_plans" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "school_id" UUID NOT NULL DEFAULT (current_setting('app.school_id'::text))::uuid,
    "item_ids" UUID[],
    "items_key" TEXT NOT NULL,
    "stage" "ContentStage",
    "language" VARCHAR(10) NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "checks" JSONB NOT NULL,
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teaching_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "official_schools_search_name_idx" ON "official_schools" USING GIN ("search_name" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "official_schools_authority_number_key" ON "official_schools"("authority", "number");

-- CreateIndex
CREATE INDEX "schools_official_school_id_idx" ON "schools"("official_school_id");

-- CreateIndex
CREATE INDEX "schools_parent_id_idx" ON "schools"("parent_id");

-- CreateIndex
CREATE INDEX "schools_asked_parent_id_idx" ON "schools"("asked_parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "schools_confirmed_official_school_key" ON "schools"("official_school_id") WHERE (confirmed_at IS NOT NULL);

-- CreateIndex
CREATE INDEX "school_agreements_waiting_idx" ON "school_agreements"("created_at") WHERE (checked_at IS NULL AND refused_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "school_agreements_school_id_version_key" ON "school_agreements"("school_id", "version");

-- CreateIndex
CREATE INDEX "school_logins_person_id_idx" ON "school_logins"("person_id");

-- CreateIndex
CREATE INDEX "school_logins_school_id_idx" ON "school_logins"("school_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_logins_user_id_school_id_key" ON "school_logins"("user_id", "school_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_keys_digest_key" ON "school_keys"("digest");

-- CreateIndex
CREATE INDEX "school_keys_class_id_idx" ON "school_keys"("class_id");

-- CreateIndex
CREATE INDEX "school_keys_enrollment_id_idx" ON "school_keys"("enrollment_id");

-- CreateIndex
CREATE INDEX "school_keys_person_id_idx" ON "school_keys"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_keys_school_id_id_key" ON "school_keys"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_keys_live_pictures_key" ON "school_keys"("enrollment_id") WHERE (kind = 'pictures' AND stopped_at IS NULL);

-- CreateIndex
CREATE INDEX "school_sessions_person_id_idx" ON "school_sessions"("person_id");

-- CreateIndex
CREATE INDEX "school_sessions_key_id_idx" ON "school_sessions"("key_id");

-- CreateIndex
CREATE INDEX "school_sessions_contact_id_idx" ON "school_sessions"("contact_id");

-- CreateIndex
CREATE INDEX "school_sessions_delivery_id_idx" ON "school_sessions"("delivery_id");

-- CreateIndex
CREATE INDEX "school_sessions_ends_at_idx" ON "school_sessions"("ends_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_sessions_token_digest_school_id_person_id_key" ON "school_sessions"("token_digest", "school_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_sessions_student_key" ON "school_sessions"("token_digest") WHERE (kind = 'student');

-- CreateIndex
CREATE INDEX "school_dues_due_at_idx" ON "school_dues"("due_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_dues_school_id_kind_row_id_key" ON "school_dues"("school_id", "kind", "row_id");

-- CreateIndex
CREATE INDEX "lesson_pins_until_idx" ON "lesson_pins"("until");

-- CreateIndex
CREATE UNIQUE INDEX "school_contracts_subscription_id_key" ON "school_contracts"("subscription_id");

-- CreateIndex
CREATE INDEX "school_contracts_school_id_idx" ON "school_contracts"("school_id");

-- CreateIndex
CREATE INDEX "school_contracts_covered_school_ids_idx" ON "school_contracts" USING GIN ("covered_school_ids");

-- CreateIndex
CREATE INDEX "school_contracts_asked_idx" ON "school_contracts"("created_at") WHERE (state = 'asked');

-- CreateIndex
CREATE INDEX "school_payments_open_idx" ON "school_payments"("due_on") WHERE (paid_on IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "school_payments_contract_id_due_on_key" ON "school_payments"("contract_id", "due_on");

-- CreateIndex
CREATE INDEX "school_people_school_id_search_name_idx" ON "school_people"("school_id", "search_name");

-- CreateIndex
CREATE INDEX "school_people_merged_into_id_idx" ON "school_people"("merged_into_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_people_school_id_id_key" ON "school_people"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_people_school_id_official_number_digest_key" ON "school_people"("school_id", "official_number_digest");

-- CreateIndex
CREATE INDEX "school_roles_person_id_idx" ON "school_roles"("person_id");

-- CreateIndex
CREATE INDEX "school_roles_class_id_idx" ON "school_roles"("class_id");

-- CreateIndex
CREATE INDEX "school_roles_class_subject_id_idx" ON "school_roles"("class_subject_id");

-- CreateIndex
CREATE INDEX "school_roles_student_id_idx" ON "school_roles"("student_id");

-- CreateIndex
CREATE INDEX "school_roles_school_id_role_idx" ON "school_roles"("school_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "school_roles_open_key" ON "school_roles"("person_id", "role", "reach", "class_id", "class_subject_id", "student_id") NULLS NOT DISTINCT WHERE (ends_at IS NULL);

-- CreateIndex
CREATE INDEX "guardians_adult_id_idx" ON "guardians"("adult_id");

-- CreateIndex
CREATE INDEX "guardians_asked_idx" ON "guardians"("school_id") WHERE (asked IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "guardians_child_id_adult_id_key" ON "guardians"("child_id", "adult_id");

-- CreateIndex
CREATE INDEX "contacts_school_id_address_idx" ON "contacts"("school_id", "address");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_school_id_id_key" ON "contacts"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_person_id_channel_address_key" ON "contacts"("person_id", "channel", "address");

-- CreateIndex
CREATE UNIQUE INDEX "school_consents_person_id_purpose_key" ON "school_consents"("person_id", "purpose");

-- CreateIndex
CREATE INDEX "person_notes_person_id_happened_on_idx" ON "person_notes"("person_id", "happened_on");

-- CreateIndex
CREATE INDEX "school_imports_school_id_created_at_idx" ON "school_imports"("school_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_years_school_id_id_key" ON "school_years"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_years_school_id_name_key" ON "school_years"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "school_classes_school_id_id_key" ON "school_classes"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_classes_year_id_name_key" ON "school_classes"("year_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "class_subjects_school_id_id_key" ON "class_subjects"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "class_subjects_school_id_class_id_id_key" ON "class_subjects"("school_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "class_subjects_class_id_subject_key_key" ON "class_subjects"("class_id", "subject_key");

-- CreateIndex
CREATE INDEX "enrollments_person_id_idx" ON "enrollments"("person_id");

-- CreateIndex
CREATE INDEX "enrollments_class_id_number_idx" ON "enrollments"("class_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_school_id_id_key" ON "enrollments"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_school_id_class_id_id_key" ON "enrollments"("school_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_school_id_class_id_id_person_id_key" ON "enrollments"("school_id", "class_id", "id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_open_main_key" ON "enrollments"("person_id") WHERE (kind = 'main' AND ends_on IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_open_number_key" ON "enrollments"("class_id", "number") WHERE (number IS NOT NULL AND ends_on IS NULL);

-- CreateIndex
CREATE INDEX "class_sessions_school_id_day_idx" ON "class_sessions"("school_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "class_sessions_place_key" ON "class_sessions"("class_subject_id", "day", "slot", "grade_key") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "assignments_class_id_created_at_idx" ON "assignments"("class_id", "created_at");

-- CreateIndex
CREATE INDEX "assignments_class_subject_id_due_at_idx" ON "assignments"("class_subject_id", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_school_id_id_key" ON "assignments"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_school_id_class_id_id_key" ON "assignments"("school_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_next_lesson_key" ON "assignments"("class_subject_id", "lesson_id") WHERE (given_by_id IS NULL AND lesson_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "works_enrollment_id_updated_at_idx" ON "works"("enrollment_id", "updated_at");

-- CreateIndex
CREATE INDEX "works_handed_in_idx" ON "works"("class_id") WHERE (state = 'handedIn');

-- CreateIndex
CREATE UNIQUE INDEX "works_school_id_assignment_id_id_person_id_key" ON "works"("school_id", "assignment_id", "id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "works_assignment_id_enrollment_id_try_key" ON "works"("assignment_id", "enrollment_id", "try");

-- CreateIndex
CREATE INDEX "work_answers_person_id_skill_id_answered_at_idx" ON "work_answers"("person_id", "skill_id", "answered_at");

-- CreateIndex
CREATE INDEX "work_answers_assignment_id_question_key_idx" ON "work_answers"("assignment_id", "question_key");

-- CreateIndex
CREATE INDEX "work_answers_waiting_idx" ON "work_answers"("assignment_id") WHERE (verdict = 'waiting');

-- CreateIndex
CREATE UNIQUE INDEX "work_answers_work_id_question_key_round_key" ON "work_answers"("work_id", "question_key", "round");

-- CreateIndex
CREATE UNIQUE INDEX "work_answers_school_id_submission_id_key" ON "work_answers"("school_id", "submission_id");

-- CreateIndex
CREATE INDEX "masteries_school_id_skill_id_idx" ON "masteries"("school_id", "skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "masteries_person_id_skill_id_key" ON "masteries"("person_id", "skill_id");

-- CreateIndex
CREATE INDEX "attendance_rolls_school_id_day_idx" ON "attendance_rolls"("school_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_rolls_school_id_class_id_id_key" ON "attendance_rolls"("school_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_rolls_class_id_day_slot_key" ON "attendance_rolls"("class_id", "day", "slot");

-- CreateIndex
CREATE INDEX "attendance_marks_enrollment_id_idx" ON "attendance_marks"("enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_marks_roll_id_enrollment_id_key" ON "attendance_marks"("roll_id", "enrollment_id");

-- CreateIndex
CREATE INDEX "absences_school_id_starts_on_idx" ON "absences"("school_id", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "absences_school_id_id_key" ON "absences"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "absences_person_id_starts_on_key" ON "absences"("person_id", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "absences_open_alarm_key" ON "absences"("person_id") WHERE (state = 'alarm');

-- CreateIndex
CREATE INDEX "mark_columns_assignment_id_idx" ON "mark_columns"("assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "mark_columns_school_id_class_id_id_key" ON "mark_columns"("school_id", "class_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "mark_columns_class_subject_id_key_key" ON "mark_columns"("class_subject_id", "key");

-- CreateIndex
CREATE INDEX "marks_enrollment_id_idx" ON "marks"("enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "marks_column_id_enrollment_id_key" ON "marks"("column_id", "enrollment_id");

-- CreateIndex
CREATE INDEX "term_results_class_id_idx" ON "term_results"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "term_results_place_key" ON "term_results"("enrollment_id", "class_subject_id", "term_key") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "concerns_person_id_idx" ON "concerns"("person_id");

-- CreateIndex
CREATE INDEX "concerns_open_idx" ON "concerns"("school_id") WHERE (closed_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "concerns_open_key" ON "concerns"("person_id", "why") WHERE (closed_at IS NULL);

-- CreateIndex
CREATE INDEX "school_messages_school_id_created_at_idx" ON "school_messages"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "school_messages_thread_id_idx" ON "school_messages"("thread_id");

-- CreateIndex
CREATE INDEX "school_messages_about_id_idx" ON "school_messages"("about_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_messages_school_id_id_key" ON "school_messages"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "school_messages_school_id_absence_id_key" ON "school_messages"("school_id", "absence_id");

-- CreateIndex
CREATE INDEX "message_deliveries_person_id_created_at_idx" ON "message_deliveries"("person_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "message_deliveries_school_id_id_key" ON "message_deliveries"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "message_deliveries_message_id_person_id_key" ON "message_deliveries"("message_id", "person_id");

-- CreateIndex
CREATE INDEX "meeting_slots_child_id_idx" ON "meeting_slots"("child_id");

-- CreateIndex
CREATE INDEX "meeting_slots_taken_by_id_idx" ON "meeting_slots"("taken_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_slots_teacher_id_starts_at_key" ON "meeting_slots"("teacher_id", "starts_at");

-- CreateIndex
CREATE INDEX "school_receipts_held_idx" ON "school_receipts"("school_id") WHERE (outcome = 'held');

-- CreateIndex
CREATE INDEX "school_receipts_created_at_idx" ON "school_receipts"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_receipts_person_id_key_key" ON "school_receipts"("person_id", "key");

-- CreateIndex
CREATE INDEX "school_history_school_id_created_at_idx" ON "school_history"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "school_history_person_id_created_at_idx" ON "school_history"("person_id", "created_at");

-- CreateIndex
CREATE INDEX "school_history_actor_id_created_at_idx" ON "school_history"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "school_history_target_id_idx" ON "school_history"("target_id");

-- CreateIndex
CREATE INDEX "curriculum_frameworks_publisher_id_idx" ON "curriculum_frameworks"("publisher_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_frameworks_school_id_id_key" ON "curriculum_frameworks"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_frameworks_school_id_publisher_name_version_key" ON "curriculum_frameworks"("school_id", "publisher", "name", "version");

-- CreateIndex
CREATE INDEX "curriculum_items_parent_id_idx" ON "curriculum_items"("parent_id");

-- CreateIndex
CREATE INDEX "curriculum_items_framework_id_position_idx" ON "curriculum_items"("framework_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_items_school_id_id_key" ON "curriculum_items"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_items_framework_id_publisher_id_key" ON "curriculum_items"("framework_id", "publisher_id");

-- CreateIndex
CREATE INDEX "curriculum_item_skills_skill_id_idx" ON "curriculum_item_skills"("skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_item_skills_item_id_skill_id_key" ON "curriculum_item_skills"("item_id", "skill_id");

-- CreateIndex
CREATE INDEX "curriculum_item_lessons_lesson_id_idx" ON "curriculum_item_lessons"("lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_item_lessons_item_id_lesson_id_key" ON "curriculum_item_lessons"("item_id", "lesson_id");

-- CreateIndex
CREATE INDEX "teaching_plans_item_ids_idx" ON "teaching_plans" USING GIN ("item_ids");

-- CreateIndex
CREATE UNIQUE INDEX "teaching_plans_version_key" ON "teaching_plans"("school_id", "items_key", "stage", "language", "version") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "courses_curriculum_idx" ON "courses"("curriculum_id", "grade_key", "subject_key", "language") WHERE (curriculum_id IS NOT NULL);

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_id_fkey" FOREIGN KEY ("id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_asked_parent_id_fkey" FOREIGN KEY ("asked_parent_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_official_school_id_fkey" FOREIGN KEY ("official_school_id") REFERENCES "official_schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_agreements" ADD CONSTRAINT "school_agreements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "school_classes"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "enrollments"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_key_id_fkey" FOREIGN KEY ("school_id", "key_id") REFERENCES "school_keys"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_contact_id_fkey" FOREIGN KEY ("school_id", "contact_id") REFERENCES "contacts"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_delivery_id_fkey" FOREIGN KEY ("school_id", "delivery_id") REFERENCES "message_deliveries"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_dues" ADD CONSTRAINT "school_dues_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_contracts" ADD CONSTRAINT "school_contracts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_contracts" ADD CONSTRAINT "school_contracts_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_payments" ADD CONSTRAINT "school_payments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "school_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_people" ADD CONSTRAINT "school_people_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_people" ADD CONSTRAINT "school_people_school_id_merged_into_id_fkey" FOREIGN KEY ("school_id", "merged_into_id") REFERENCES "school_people"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "school_classes"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_school_id_child_id_fkey" FOREIGN KEY ("school_id", "child_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_school_id_adult_id_fkey" FOREIGN KEY ("school_id", "adult_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_consents" ADD CONSTRAINT "school_consents_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_notes" ADD CONSTRAINT "person_notes_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_imports" ADD CONSTRAINT "school_imports_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_years" ADD CONSTRAINT "school_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_classes" ADD CONSTRAINT "school_classes_school_id_year_id_fkey" FOREIGN KEY ("school_id", "year_id") REFERENCES "school_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "school_classes"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "school_classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_school_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "works" ADD CONSTRAINT "works_school_id_class_id_assignment_id_fkey" FOREIGN KEY ("school_id", "class_id", "assignment_id") REFERENCES "assignments"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "works" ADD CONSTRAINT "works_school_id_class_id_enrollment_id_person_id_fkey" FOREIGN KEY ("school_id", "class_id", "enrollment_id", "person_id") REFERENCES "enrollments"("school_id", "class_id", "id", "person_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_answers" ADD CONSTRAINT "work_answers_school_id_assignment_id_work_id_person_id_fkey" FOREIGN KEY ("school_id", "assignment_id", "work_id", "person_id") REFERENCES "works"("school_id", "assignment_id", "id", "person_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "masteries" ADD CONSTRAINT "masteries_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_rolls" ADD CONSTRAINT "attendance_rolls_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "school_classes"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_rolls" ADD CONSTRAINT "attendance_rolls_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_class_id_roll_id_fkey" FOREIGN KEY ("school_id", "class_id", "roll_id") REFERENCES "attendance_rolls"("school_id", "class_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "class_id", "enrollment_id") REFERENCES "enrollments"("school_id", "class_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absences" ADD CONSTRAINT "absences_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mark_columns" ADD CONSTRAINT "mark_columns_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mark_columns" ADD CONSTRAINT "mark_columns_school_id_assignment_id_fkey" FOREIGN KEY ("school_id", "assignment_id") REFERENCES "assignments"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_school_id_class_id_column_id_fkey" FOREIGN KEY ("school_id", "class_id", "column_id") REFERENCES "mark_columns"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marks" ADD CONSTRAINT "marks_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "class_id", "enrollment_id") REFERENCES "enrollments"("school_id", "class_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "class_id", "enrollment_id") REFERENCES "enrollments"("school_id", "class_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id", "class_id", "class_subject_id") REFERENCES "class_subjects"("school_id", "class_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concerns" ADD CONSTRAINT "concerns_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_about_id_fkey" FOREIGN KEY ("school_id", "about_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_absence_id_fkey" FOREIGN KEY ("school_id", "absence_id") REFERENCES "absences"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_thread_id_fkey" FOREIGN KEY ("school_id", "thread_id") REFERENCES "school_messages"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_school_id_message_id_fkey" FOREIGN KEY ("school_id", "message_id") REFERENCES "school_messages"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_school_id_child_id_fkey" FOREIGN KEY ("school_id", "child_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_receipts" ADD CONSTRAINT "school_receipts_school_id_person_id_fkey" FOREIGN KEY ("school_id", "person_id") REFERENCES "school_people"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_items" ADD CONSTRAINT "curriculum_items_school_id_framework_id_fkey" FOREIGN KEY ("school_id", "framework_id") REFERENCES "curriculum_frameworks"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_items" ADD CONSTRAINT "curriculum_items_school_id_parent_id_fkey" FOREIGN KEY ("school_id", "parent_id") REFERENCES "curriculum_items"("school_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_item_skills" ADD CONSTRAINT "curriculum_item_skills_school_id_item_id_fkey" FOREIGN KEY ("school_id", "item_id") REFERENCES "curriculum_items"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_item_lessons" ADD CONSTRAINT "curriculum_item_lessons_school_id_item_id_fkey" FOREIGN KEY ("school_id", "item_id") REFERENCES "curriculum_items"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A school's records are closed to the connection our apps use. `zoonk_schools_owner` owns their tables,
-- and `zoonk_schools` may use them under row security. Nobody signs in as either: the app's role may
-- switch to them for one transaction and inherits nothing, so a query that forgot to is refused.
--
-- Roles belong to the whole server, which can hold many of our databases, so another one may have made
-- them already or be making them now.
DO $$
DECLARE
  name TEXT;
BEGIN
  FOREACH name IN ARRAY ARRAY['zoonk_schools_owner', 'zoonk_schools'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = name) THEN
      BEGIN
        EXECUTE format('CREATE ROLE %I NOLOGIN', name);
      EXCEPTION WHEN duplicate_object OR unique_violation THEN
        NULL;
      END;
    END IF;

    IF NOT pg_has_role(CURRENT_USER, name, 'SET') THEN
      EXECUTE format('GRANT %I TO CURRENT_USER WITH INHERIT FALSE, SET TRUE', name);
    END IF;
  END LOOP;
END $$;

GRANT USAGE, CREATE ON SCHEMA public TO zoonk_schools_owner;
GRANT USAGE ON SCHEMA public TO zoonk_schools;

-- Closes one table: its owner, its default, its row security and its rights. A new school table calls it in
-- the migration that makes it, between `SET ROLE zoonk_schools_owner` and `RESET ROLE`.
--
-- A read reaches the schools named in `app.school_ids`, and a change only the one in `app.school_id`. Both
-- are asked for without "missing is fine", so naming nobody is an error and never an empty list. They stand
-- inside a SELECT so Postgres reads each once for a query and not once for each row.
CREATE FUNCTION protect_school_table(target REGCLASS, rights TEXT DEFAULT 'SELECT, INSERT, UPDATE, DELETE', is_library BOOLEAN DEFAULT FALSE)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  readable TEXT := 'school_id = ANY ((SELECT current_setting(''app.school_ids'')::uuid[])::uuid[])';
  changeable TEXT := 'school_id = (SELECT current_setting(''app.school_id'')::uuid)';
BEGIN
  IF is_library THEN
    readable := format('school_id = %L::uuid OR %s', '00000000-0000-0000-0000-000000000000', readable);
  END IF;

  EXECUTE format('ALTER TABLE %s ALTER COLUMN school_id SET DEFAULT (current_setting(''app.school_id''::text))::uuid', target);
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format('DROP POLICY IF EXISTS school_read ON %s', target);
  EXECUTE format('DROP POLICY IF EXISTS school_insert ON %s', target);
  EXECUTE format('DROP POLICY IF EXISTS school_update ON %s', target);
  EXECUTE format('DROP POLICY IF EXISTS school_delete ON %s', target);
  EXECUTE format('CREATE POLICY school_read ON %s FOR SELECT TO zoonk_schools USING (%s)', target, readable);
  EXECUTE format('CREATE POLICY school_insert ON %s FOR INSERT TO zoonk_schools WITH CHECK (%s)', target, changeable);
  EXECUTE format('CREATE POLICY school_update ON %s FOR UPDATE TO zoonk_schools USING (%s) WITH CHECK (%s)', target, changeable, changeable);
  EXECUTE format('CREATE POLICY school_delete ON %s FOR DELETE TO zoonk_schools USING (%s)', target, changeable);
  EXECUTE format('REVOKE ALL ON %s FROM PUBLIC, zoonk_schools', target);
  EXECUTE format('GRANT %s ON %s TO zoonk_schools', rights, target);
  EXECUTE format('ALTER TABLE %s OWNER TO zoonk_schools_owner', target);
END $$;

SELECT protect_school_table('school_people');
SELECT protect_school_table('school_roles');
SELECT protect_school_table('guardians');
SELECT protect_school_table('contacts');
SELECT protect_school_table('school_consents');
SELECT protect_school_table('person_notes');
SELECT protect_school_table('school_imports');
SELECT protect_school_table('school_years');
SELECT protect_school_table('school_classes');
SELECT protect_school_table('class_subjects');
SELECT protect_school_table('enrollments');
SELECT protect_school_table('class_sessions');
SELECT protect_school_table('assignments');
SELECT protect_school_table('works');
SELECT protect_school_table('work_answers');
SELECT protect_school_table('masteries');
SELECT protect_school_table('attendance_rolls');
SELECT protect_school_table('attendance_marks');
SELECT protect_school_table('absences');
SELECT protect_school_table('mark_columns');
SELECT protect_school_table('marks');
SELECT protect_school_table('term_results');
SELECT protect_school_table('concerns');
SELECT protect_school_table('school_messages');
SELECT protect_school_table('message_deliveries');
SELECT protect_school_table('meeting_slots');
SELECT protect_school_table('school_receipts');

-- Added to and read, never changed.
SELECT protect_school_table('school_history', 'SELECT, INSERT');

-- Everyone reads what's shared, and a school's own curriculum is only its own.
SELECT protect_school_table('curriculum_frameworks', is_library => TRUE);
SELECT protect_school_table('curriculum_items', is_library => TRUE);
SELECT protect_school_table('curriculum_item_skills', is_library => TRUE);
SELECT protect_school_table('curriculum_item_lessons', is_library => TRUE);
SELECT protect_school_table('teaching_plans', is_library => TRUE);

-- Lookup tables stay the ordinary connection's, since they're read before we know the school. A change to a
-- school's records gets only the rights it needs on them, for that school. Who's confirmed, which network a
-- school is in and what a contract says are never among them.
ALTER TABLE official_schools ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON official_schools FOR SELECT TO zoonk_schools USING (TRUE);
GRANT SELECT ON official_schools TO zoonk_schools;

ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON schools FOR SELECT TO zoonk_schools
  USING (id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_update ON schools FOR UPDATE TO zoonk_schools
  USING (id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, UPDATE (name, crest_url, color, time_zone, is_public, settings, updated_at) ON schools TO zoonk_schools;
GRANT REFERENCES ON schools TO zoonk_schools_owner;

DO $$
DECLARE
  target TEXT;
BEGIN
  FOREACH target IN ARRAY ARRAY['school_agreements', 'school_logins', 'school_keys', 'school_sessions', 'school_dues'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('CREATE POLICY school_read ON %I FOR SELECT TO zoonk_schools USING (school_id = ANY ((SELECT current_setting(''app.school_ids'')::uuid[])::uuid[]))', target);
    EXECUTE format('CREATE POLICY school_insert ON %I FOR INSERT TO zoonk_schools WITH CHECK (school_id = (SELECT current_setting(''app.school_id'')::uuid))', target);
  END LOOP;

  FOREACH target IN ARRAY ARRAY['school_logins', 'school_keys', 'school_sessions', 'school_dues'] LOOP
    EXECUTE format('CREATE POLICY school_update ON %I FOR UPDATE TO zoonk_schools USING (school_id = (SELECT current_setting(''app.school_id'')::uuid)) WITH CHECK (school_id = (SELECT current_setting(''app.school_id'')::uuid))', target);
    EXECUTE format('CREATE POLICY school_delete ON %I FOR DELETE TO zoonk_schools USING (school_id = (SELECT current_setting(''app.school_id'')::uuid))', target);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO zoonk_schools', target);
  END LOOP;
END $$;

GRANT SELECT, INSERT (school_id, version, accepted_at, accepted_by_id, accepted_by_name, accepted_as, created_at, updated_at)
  ON school_agreements TO zoonk_schools;

-- It names a lesson and a version, and no school.
ALTER TABLE lesson_pins ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON lesson_pins FOR SELECT TO zoonk_schools USING (TRUE);
CREATE POLICY school_insert ON lesson_pins FOR INSERT TO zoonk_schools WITH CHECK (TRUE);
CREATE POLICY school_update ON lesson_pins FOR UPDATE TO zoonk_schools USING (TRUE) WITH CHECK (TRUE);
GRANT SELECT, INSERT, UPDATE (until, updated_at) ON lesson_pins TO zoonk_schools;

ALTER TABLE school_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON school_contracts FOR SELECT TO zoonk_schools
  USING (school_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
GRANT SELECT (id, state, school_id, covered_school_ids, students, price, currency, starts_on, ends_on, pay_how, order_number, file_url, created_at, updated_at)
  ON school_contracts TO zoonk_schools;

ALTER TABLE school_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON school_payments FOR SELECT TO zoonk_schools
  USING (contract_id IN (SELECT id FROM school_contracts));
GRANT SELECT (id, contract_id, due_on, amount, paid_on, created_at, updated_at) ON school_payments TO zoonk_schools;

-- Until we know who answers for a school, and have read its place's privacy law, it's a practice space:
-- first names or numbers, and no birth date, official number, family, health note or way for a child to
-- sign in. `inSchools` says which it is, so no way in can forget to ask.
SET ROLE zoonk_schools_owner;

CREATE POLICY school_records ON school_people AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON school_people AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON guardians AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON school_consents AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON person_notes AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK (area = 'notes' OR (SELECT current_setting('app.keeps_records')) = 'on');

RESET ROLE;

CREATE POLICY school_records ON school_keys AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK (kind = 'invitation' OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON school_sessions AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');
