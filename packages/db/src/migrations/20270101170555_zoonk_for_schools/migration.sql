-- `official_schools` is searched by part of its name.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE "AbsenceState" AS ENUM('announced', 'asked', 'toRead', 'explained', 'alarm', 'closed');
CREATE TYPE "AnswerVerdict" AS ENUM('right', 'wrong', 'waiting', 'notAnAnswer', 'practice');
CREATE TYPE "AnswerVia" AS ENUM('screen', 'sheet', 'card', 'tap');
CREATE TYPE "AssignmentKind" AS ENUM('lesson', 'practice', 'quickCheck', 'test', 'writing', 'readAloud', 'file');
CREATE TYPE "AttendanceMeaning" AS ENUM('excused', 'late', 'notExpected', 'present', 'unexcused');
CREATE TYPE "ClassSessionState" AS ENUM('planned', 'taught', 'skipped');
CREATE TYPE "ContactChannel" AS ENUM('email', 'text', 'whatsapp', 'call');
CREATE TYPE "ContentPayer" AS ENUM('contract', 'trial', 'zoonk');
CREATE TYPE "ContentPiece" AS ENUM('classPlan', 'lessons', 'languageLesson', 'levelTest', 'ownLesson', 'topicLesson', 'writingTask');
CREATE TYPE "ContentStage" AS ENUM('children', 'firstReaders', 'youngTeens');
CREATE TYPE "ContentWritingState" AS ENUM('writing', 'written', 'stopped');
CREATE TYPE "ContractPriceUnit" AS ENUM('everyone', 'personMonth');
CREATE TYPE "ContractProduct" AS ENUM('schools');
CREATE TYPE "ContractState" AS ENUM('asked', 'agreed', 'declined');
CREATE TYPE "CurriculumTextUse" AS ENUM('ownWords', 'show', 'thisSchool');
CREATE TYPE "DeliveryState" AS ENUM('waiting', 'sending', 'sent', 'unreached', 'stopped');
CREATE TYPE "EnrollmentKind" AS ENUM('main', 'extra');
CREATE TYPE "PersonNoteArea" AS ENUM('notes', 'health');
CREATE TYPE "ReceiptOutcome" AS ENUM('done', 'refused', 'held');
CREATE TYPE "ResultTallyAbout" AS ENUM('whole', 'skill', 'question', 'point');
CREATE TYPE "SchoolAction" AS ENUM('see', 'change');
CREATE TYPE "SchoolImportState" AS ENUM('reading', 'asking', 'saved', 'undone');
CREATE TYPE "SchoolKeyKind" AS ENUM('board', 'classCode', 'card', 'pictures', 'invitation', 'reply');
CREATE TYPE "SchoolKind" AS ENUM('school', 'network', 'solo');
CREATE TYPE "SchoolReach" AS ENUM('school', 'network', 'schoolClass', 'classSubject', 'student');
CREATE TYPE "SchoolSessionKind" AS ENUM('student', 'family');
CREATE TYPE "SchoolYearState" AS ENUM('draft', 'open', 'closed');
CREATE TYPE "WorkState" AS ENUM('started', 'handedIn', 'finished');
ALTER TYPE "ContentFixUnit" ADD VALUE 'official_item';
ALTER TYPE "FollowUpKind" ADD VALUE 'correct_given_questions';
CREATE TABLE "content_writings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"item_id" uuid NOT NULL,
	"piece" "ContentPiece" NOT NULL,
	"language" varchar(10) NOT NULL,
	"stage" "ContentStage",
	"grade_key" text NOT NULL,
	"subject_key" text NOT NULL,
	"minutes" smallint NOT NULL,
	"state" "ContentWritingState" DEFAULT 'writing'::"ContentWritingState" NOT NULL,
	"can_wait" boolean DEFAULT false NOT NULL,
	"tries" smallint DEFAULT 0 NOT NULL,
	"payer" "ContentPayer" NOT NULL,
	"organization_id" uuid,
	"subscription_id" uuid,
	"forecast_usd" double precision NOT NULL,
	"saved" jsonb DEFAULT '{}' NOT NULL,
	"ended_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE TABLE "school_ai_days" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"payer" "ContentPayer" NOT NULL,
	"day" date NOT NULL,
	"cost_usd" double precision NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE TABLE "contract_payments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"contract_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"amount" bigint,
	"paid_on" date,
	"file_url" text,
	"file_name" text,
	"said_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "contract_payments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "organization_contracts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"product" "ContractProduct" NOT NULL,
	"state" "ContractState" DEFAULT 'asked'::"ContractState" NOT NULL,
	"organization_id" uuid,
	"covered_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"asked_for" text,
	"contact_name" text,
	"contact_role" text,
	"contact_email" text,
	"contact_phone" text,
	"people" integer,
	"price" bigint,
	"price_unit" "ContractPriceUnit" DEFAULT 'everyone'::"ContractPriceUnit" NOT NULL,
	"currency" varchar(3),
	"starts_on" date,
	"ends_on" date,
	"agreed_ends_on" date,
	"replaces_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"pay_how" text,
	"pay_every_months" smallint,
	"order_number" text,
	"content_usd" integer,
	"file_url" text,
	"file_name" text,
	"notes" text,
	"subscription_id" uuid,
	"spends_from_id" uuid,
	"given_by_id" uuid,
	"given_at" timestamp(3),
	"ended_by_id" uuid,
	"ended_at" timestamp(3),
	"ended_why" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "organization_contracts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "lesson_pins" (
	"lesson_id" uuid,
	"version" integer,
	"until" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_pins_pkey" PRIMARY KEY("lesson_id","version")
);
ALTER TABLE "lesson_pins" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "absences" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"day" date NOT NULL,
	"state" "AbsenceState" NOT NULL,
	"reason" text,
	"story" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "absences" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"class_subject_id" uuid NOT NULL,
	"kind" "AssignmentKind" NOT NULL,
	"title" text,
	"lesson_id" uuid,
	"lesson_version" integer,
	"content" jsonb,
	"given_by_id" uuid,
	"enrollment_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"grade_key" text,
	"opens_at" timestamp(3),
	"due_at" timestamp(3),
	"rules" jsonb DEFAULT '{}' NOT NULL,
	"results_at" timestamp(3),
	"round_test_id" uuid,
	"round_revision" integer,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "assignments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "attendance_marks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"roll_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"meaning" "AttendanceMeaning" NOT NULL,
	"code" text NOT NULL,
	"minutes" smallint,
	"reason" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "attendance_marks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "attendance_rolls" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"day" date NOT NULL,
	"slot" smallint DEFAULT 1 NOT NULL,
	"class_subject_id" uuid,
	"expected" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"taken_by_id" uuid,
	"taken_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "attendance_rolls" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "class_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_subject_id" uuid NOT NULL,
	"day" date NOT NULL,
	"slot" smallint DEFAULT 1 NOT NULL,
	"grade_key" text,
	"state" "ClassSessionState" DEFAULT 'planned'::"ClassSessionState" NOT NULL,
	"item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"plan_id" uuid,
	"seen_plan_id" uuid,
	"planned_by_id" uuid,
	"own_plan" jsonb,
	"taught_item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"note" text,
	"review" jsonb,
	"open_until" timestamp(3),
	"board" jsonb,
	"photo_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "class_sessions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "class_subjects" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"subject_key" text NOT NULL,
	"meets" jsonb DEFAULT '[]' NOT NULL,
	"grades" jsonb DEFAULT '[]' NOT NULL,
	"may_go_ahead" boolean DEFAULT false NOT NULL,
	"weekly" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "class_subjects" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "concerns" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"why" text NOT NULL,
	"seen" jsonb NOT NULL,
	"told" jsonb DEFAULT '[]' NOT NULL,
	"next_step" text,
	"owner_id" uuid,
	"look_again_on" date,
	"helped" boolean,
	"closed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "concerns" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"channel" "ContactChannel" NOT NULL,
	"address" text NOT NULL,
	"language" varchar(10),
	"verified_at" timestamp(3),
	"agreed_at" timestamp(3),
	"agreed_how" jsonb,
	"stopped_at" timestamp(3),
	"returned_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "contacts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "curriculum_frameworks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"publisher_id" text NOT NULL,
	"publisher" text NOT NULL,
	"name" text NOT NULL,
	"version" text NOT NULL,
	"place" varchar(6),
	"language" varchar(10) NOT NULL,
	"source" text,
	"license" text,
	"credit" text,
	"text_use" "CurriculumTextUse" NOT NULL,
	"is_exam" boolean DEFAULT false NOT NULL,
	"valid_from" date,
	"valid_to" date,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "curriculum_frameworks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "curriculum_item_lessons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"item_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"parts" text[] DEFAULT '{}'::text[] NOT NULL,
	"checked_by" text,
	"checked_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "curriculum_item_lessons" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "curriculum_item_skills" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"item_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"share" double precision NOT NULL,
	"linked_by" text NOT NULL,
	"checked_by" text,
	"checked_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "curriculum_item_skills" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "curriculum_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"framework_id" uuid NOT NULL,
	"publisher_id" text NOT NULL,
	"code" text,
	"other_codes" text[] DEFAULT '{}'::text[] NOT NULL,
	"covers" text[] DEFAULT '{}'::text[] NOT NULL,
	"text" text NOT NULL,
	"short_title" text,
	"picture" text,
	"kind" text NOT NULL,
	"parent_id" uuid,
	"position" integer NOT NULL,
	"grade_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"subject_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"is_teachable" boolean NOT NULL,
	"is_writing" boolean DEFAULT false NOT NULL,
	"replaced_by" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "curriculum_items" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "enrollments" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"grade_key" text NOT NULL,
	"number" smallint,
	"kind" "EnrollmentKind" DEFAULT 'main'::"EnrollmentKind" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"why_ended" text,
	"brought" jsonb,
	"beside_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "enrollments" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "guardians" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"child_id" uuid NOT NULL,
	"adult_id" uuid NOT NULL,
	"relation" text NOT NULL,
	"may_see" boolean DEFAULT false NOT NULL,
	"may_pick_up" boolean DEFAULT false NOT NULL,
	"gets_messages" boolean DEFAULT false NOT NULL,
	"asked" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "guardians" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "mark_columns" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"class_subject_id" uuid NOT NULL,
	"term_key" text NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"assignment_id" uuid,
	"weight" double precision DEFAULT 1 NOT NULL,
	"is_recovery" boolean DEFAULT false NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "mark_columns" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "marks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"column_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"number" double precision,
	"level" text,
	"is_excused" boolean DEFAULT false NOT NULL,
	"changed_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "marks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "masteries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"state" "MasteryState" DEFAULT 'new'::"MasteryState" NOT NULL,
	"stability" double precision DEFAULT 0 NOT NULL,
	"difficulty" double precision DEFAULT 0 NOT NULL,
	"due" timestamp(3),
	"last_reviewed_at" timestamp(3),
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"recall_days" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "masteries" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "meeting_slots" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"teacher_id" uuid NOT NULL,
	"starts_at" timestamp(3) NOT NULL,
	"ends_at" timestamp(3) NOT NULL,
	"how" text NOT NULL,
	"place" text,
	"taken_by_id" uuid,
	"child_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "meeting_slots" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "message_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"message_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"talk_id" uuid DEFAULT uuidv7() NOT NULL,
	"child_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"state" "DeliveryState" DEFAULT 'waiting'::"DeliveryState" NOT NULL,
	"tries" jsonb DEFAULT '[]' NOT NULL,
	"opened_at" timestamp(3),
	"answer" jsonb,
	"answered_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "message_deliveries" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "official_schools" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"authority" text NOT NULL,
	"number" text NOT NULL,
	"name" text NOT NULL,
	"search_name" text NOT NULL,
	"place" varchar(6) NOT NULL,
	"town" text,
	"stages" text[] DEFAULT '{}'::text[] NOT NULL,
	"is_public" boolean,
	"email" text,
	"phone" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "official_schools" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "own_lessons" (
	"id" uuid PRIMARY KEY,
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"subject_key" text NOT NULL,
	"grade_key" text NOT NULL,
	"title" text NOT NULL,
	"item_id" uuid,
	"is_shared" boolean DEFAULT false NOT NULL,
	"lesson_id" uuid,
	"language" varchar(10),
	"stage" "ContentStage",
	"made_by_id" uuid NOT NULL,
	"asked_at" timestamp(3) DEFAULT now() NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "own_lessons" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "person_notes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"area" "PersonNoteArea" NOT NULL,
	"kind" text NOT NULL,
	"words" text,
	"is_alert" boolean DEFAULT false NOT NULL,
	"family_sees" boolean DEFAULT false NOT NULL,
	"happened_on" date NOT NULL,
	"written_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "person_notes_alert_is_health" CHECK (((NOT is_alert) OR (area = 'health'::"PersonNoteArea")))
);
ALTER TABLE "person_notes" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "reading_texts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"key" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"author" text,
	"source" text,
	"words" integer NOT NULL,
	"level" double precision NOT NULL,
	"measure" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "reading_texts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "record_holds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid,
	"why" text NOT NULL,
	"asked_by" text NOT NULL,
	"until" date NOT NULL,
	"made_by_id" uuid,
	"ended_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "record_holds" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "result_tallies" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"grade_key" text NOT NULL,
	"subject_key" text NOT NULL,
	"month" date,
	"round_test_id" uuid,
	"about" "ResultTallyAbout" NOT NULL,
	"about_key" text DEFAULT '' NOT NULL,
	"students" integer NOT NULL,
	"asked" integer DEFAULT 0 NOT NULL,
	"right" integer DEFAULT 0 NOT NULL,
	"levels" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"up" integer DEFAULT 0 NOT NULL,
	"down" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "result_tallies" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "round_tests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"round_id" uuid NOT NULL,
	"grade_key" text NOT NULL,
	"subject_key" text NOT NULL,
	"content" jsonb NOT NULL,
	"rules" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "round_tests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_admissions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"asked_by_id" uuid NOT NULL,
	"official_school_id" uuid,
	"school_name" text NOT NULL,
	"school_town" text,
	"email" text,
	"colleague_name" text,
	"colleague_email" text,
	"colleague_id" uuid,
	"version" text,
	"accepted_at" timestamp(3),
	"accepted_by_name" text,
	"colleague_said_yes_at" timestamp(3),
	"colleague_said_no_at" timestamp(3),
	"approved_at" timestamp(3),
	"refused_at" timestamp(3),
	"stopped_at" timestamp(3),
	"checked_by_id" uuid,
	"check_note" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "school_admissions_approved_check" CHECK (((approved_at IS NULL) OR ((email IS NOT NULL) AND (accepted_at IS NOT NULL) AND (colleague_said_yes_at IS NOT NULL) AND (colleague_said_no_at IS NULL) AND (refused_at IS NULL))))
);
ALTER TABLE "school_admissions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_agreements" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"version" text NOT NULL,
	"accepted_at" timestamp(3) NOT NULL,
	"accepted_by_id" uuid NOT NULL,
	"accepted_by_name" text NOT NULL,
	"accepted_as" text NOT NULL,
	"checked_at" timestamp(3),
	"refused_at" timestamp(3),
	"checked_by_id" uuid,
	"check_note" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_agreements" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_classes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"year_id" uuid NOT NULL,
	"name" text NOT NULL,
	"grade_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"shift" text,
	"room" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_classes" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_consents" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"answer" boolean NOT NULL,
	"answered_at" timestamp(3) NOT NULL,
	"answered_by_id" uuid,
	"answered_by" text NOT NULL,
	"proof" jsonb NOT NULL,
	"withdrawn_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_consents" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_dues" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"kind" text NOT NULL,
	"row_id" uuid NOT NULL,
	"due_at" timestamp(3) NOT NULL,
	"begun_at" timestamp(3),
	"tries" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_dues" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_history" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"actor_id" uuid,
	"actor_name" text NOT NULL,
	"actor_role" text NOT NULL,
	"capability" text NOT NULL,
	"area" text NOT NULL,
	"action" "SchoolAction" NOT NULL,
	"person_id" uuid,
	"class_id" uuid,
	"target_id" uuid NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_history" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_imports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"state" "SchoolImportState" DEFAULT 'reading'::"SchoolImportState" NOT NULL,
	"file_name" text NOT NULL,
	"content" text NOT NULL,
	"made" jsonb,
	"started_by_id" uuid,
	"saved_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_imports" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_join_asks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"user_id" uuid NOT NULL,
	"asked_at" timestamp(3) DEFAULT now() NOT NULL,
	"closed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_join_asks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_keys" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"kind" "SchoolKeyKind" NOT NULL,
	"digest" text NOT NULL,
	"class_id" uuid,
	"enrollment_id" uuid,
	"person_id" uuid,
	"offers" jsonb,
	"phone" text,
	"wrong_tries" smallint DEFAULT 0 NOT NULL,
	"tried_on" date,
	"stopped_at" timestamp(3),
	"ends_at" timestamp(3),
	"used_at" timestamp(3),
	"emailed_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_keys" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_logins" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"user_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_logins" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_messages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"sender_id" uuid,
	"from_family" boolean DEFAULT false NOT NULL,
	"audience" jsonb,
	"words" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"translations" jsonb DEFAULT '{}' NOT NULL,
	"voice" jsonb DEFAULT '{}' NOT NULL,
	"about_id" uuid,
	"absence_id" uuid,
	"asks" jsonb,
	"thread_id" uuid,
	"is_urgent" boolean DEFAULT false NOT NULL,
	"undo_until" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_messages" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_people" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"given_name" text NOT NULL,
	"family_name" text,
	"called_name" text,
	"search_name" text NOT NULL,
	"birth_date" date,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"photo_url" text,
	"buddy_kind" "BuddyKind",
	"buddy_name" varchar(24),
	"wants_signing" boolean DEFAULT false NOT NULL,
	"official_numbers" text,
	"home_address" text,
	"official_number_digest" text,
	"merged_into_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_people" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_receipts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"key" uuid NOT NULL,
	"capability" text NOT NULL,
	"digest" text NOT NULL,
	"outcome" "ReceiptOutcome" NOT NULL,
	"output" jsonb,
	"asked" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_receipts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"role" text NOT NULL,
	"reach" "SchoolReach" NOT NULL,
	"class_id" uuid,
	"class_subject_id" uuid,
	"student_id" uuid,
	"starts_at" timestamp(3) DEFAULT now() NOT NULL,
	"ends_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_roles" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"token_digest" text NOT NULL,
	"kind" "SchoolSessionKind" NOT NULL,
	"person_id" uuid NOT NULL,
	"key_id" uuid,
	"contact_id" uuid,
	"email_id" uuid,
	"ends_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_sessions" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_town_asks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid NOT NULL,
	"town_id" uuid NOT NULL,
	"asked_at" timestamp(3) DEFAULT now() NOT NULL,
	"asked_by_name" text NOT NULL,
	"refused_at" timestamp(3),
	"accepted_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_town_asks" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "school_years" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"name" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"state" "SchoolYearState" DEFAULT 'draft'::"SchoolYearState" NOT NULL,
	"rules" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_years" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "schools" (
	"id" uuid PRIMARY KEY,
	"kind" "SchoolKind" DEFAULT 'school'::"SchoolKind" NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"crest_url" text,
	"color" varchar(7),
	"place" varchar(6) NOT NULL,
	"town" text,
	"official_school_id" uuid,
	"official_number" text,
	"time_zone" text NOT NULL,
	"settings" jsonb DEFAULT '{}' NOT NULL,
	"confirmed_at" timestamp(3),
	"admits_students_at" timestamp(3),
	"join_asked_at" timestamp(3),
	"join_asked_by_id" uuid,
	"days_after_town_at" timestamp(3),
	"invites_emailed" integer DEFAULT 0 NOT NULL,
	"monthly_use" jsonb DEFAULT '[]' NOT NULL,
	"ai_stop" jsonb,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "schools_admits_students_check" CHECK (((admits_students_at IS NULL) OR (kind = 'solo')))
);
ALTER TABLE "schools" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "student_courses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"chapter_id" uuid,
	"level" "CefrLevel",
	"check" jsonb,
	"moved_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "student_courses" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "student_emails" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"address" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "student_emails" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "student_words" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"word_id" uuid NOT NULL,
	"text" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"learned_at" timestamp(3) DEFAULT now() NOT NULL,
	"stage" smallint DEFAULT 0 NOT NULL,
	"due_on" date,
	"recalled_on" date,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "student_words" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "teaching_plans" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"item_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"items_key" text NOT NULL,
	"stage" "ContentStage",
	"language" varchar(10) NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"checks" jsonb NOT NULL,
	"at_home_in" jsonb DEFAULT '{}' NOT NULL,
	"model" text,
	"prompt_version" text,
	"run_id" text,
	"generated_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "teaching_plans" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "term_results" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"class_subject_id" uuid,
	"term_key" text,
	"calculated" jsonb,
	"decided" jsonb,
	"why" text,
	"present" text[] DEFAULT '{}'::text[] NOT NULL,
	"comment_draft" text,
	"comment" text,
	"closed_at" timestamp(3),
	"student_sees_at" timestamp(3),
	"family_sees_at" timestamp(3),
	"first_seen_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "term_results" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "test_rounds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"title" text NOT NULL,
	"first_day" date,
	"last_day" date,
	"for_school_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"before_id" uuid,
	"given_at" timestamp(3),
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "test_rounds" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "training_lessons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"place" jsonb,
	"started_at" timestamp(3) DEFAULT now() NOT NULL,
	"finished_at" timestamp(3),
	"seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "training_lessons" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "work_answers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"assignment_id" uuid NOT NULL,
	"work_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"skill_id" uuid,
	"question_key" text NOT NULL,
	"round" smallint DEFAULT 1 NOT NULL,
	"question" jsonb,
	"answer" jsonb,
	"words" text,
	"via" "AnswerVia" NOT NULL,
	"verdict" "AnswerVerdict" NOT NULL,
	"points" double precision,
	"marked_by_id" uuid,
	"submission_id" uuid NOT NULL,
	"answered_at" timestamp(3) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "work_answers" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "works" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"class_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"try" smallint DEFAULT 1 NOT NULL,
	"state" "WorkState" DEFAULT 'started'::"WorkState" NOT NULL,
	"place" jsonb,
	"seconds" integer DEFAULT 0 NOT NULL,
	"variant" varchar(1),
	"sheet" integer,
	"file_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"words" text,
	"conversation" text,
	"first_read" jsonb,
	"decision" jsonb,
	"reply" text,
	"sent_at" timestamp(3),
	"started_at" timestamp(3) DEFAULT now() NOT NULL,
	"ends_at" timestamp(3),
	"finished_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "works" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "writing_tasks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"item_id" uuid NOT NULL,
	"stage" "ContentStage",
	"language" varchar(10) NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"checks" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "writing_tasks" ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX "content_writings_piece_key" ON "content_writings" ("item_id","piece","language","stage") NULLS NOT DISTINCT;
CREATE INDEX "content_writings_running_idx" ON "content_writings" ("updated_at") WHERE (state = 'writing'::"ContentWritingState");
CREATE INDEX "content_writings_subscription_id_idx" ON "content_writings" ("subscription_id");
CREATE UNIQUE INDEX "school_ai_days_organization_id_plan_id_payer_day_key" ON "school_ai_days" ("organization_id","plan_id","payer","day");
CREATE INDEX "school_ai_days_payer_day_idx" ON "school_ai_days" ("payer","day");
CREATE INDEX "school_ai_days_plan_id_day_idx" ON "school_ai_days" ("plan_id","day");
CREATE UNIQUE INDEX "contract_payments_contract_id_due_on_key" ON "contract_payments" ("contract_id","due_on");
CREATE INDEX "contract_payments_open_idx" ON "contract_payments" ("due_on") WHERE (paid_on IS NULL);
CREATE INDEX "organization_contracts_asked_idx" ON "organization_contracts" ("product","created_at") WHERE (state = 'asked'::"ContractState");
CREATE INDEX "organization_contracts_organization_id_idx" ON "organization_contracts" ("organization_id");
CREATE UNIQUE INDEX "organization_contracts_subscription_id_key" ON "organization_contracts" ("subscription_id");
CREATE INDEX "lesson_pins_until_idx" ON "lesson_pins" ("until");
CREATE UNIQUE INDEX "absences_person_id_day_key" ON "absences" ("person_id","day");
CREATE INDEX "absences_school_id_day_idx" ON "absences" ("school_id","day");
CREATE UNIQUE INDEX "absences_school_id_id_key" ON "absences" ("school_id","id");
CREATE INDEX "assignments_class_id_created_at_idx" ON "assignments" ("class_id","created_at");
CREATE INDEX "assignments_class_subject_id_due_at_idx" ON "assignments" ("class_subject_id","due_at");
CREATE UNIQUE INDEX "assignments_next_lesson_key" ON "assignments" ("class_subject_id","lesson_id") WHERE ((given_by_id IS NULL) AND (lesson_id IS NOT NULL));
CREATE UNIQUE INDEX "assignments_class_subject_id_round_test_id_key" ON "assignments" ("class_subject_id","round_test_id");
CREATE UNIQUE INDEX "assignments_school_id_class_id_id_key" ON "assignments" ("school_id","class_id","id");
CREATE UNIQUE INDEX "assignments_school_id_id_key" ON "assignments" ("school_id","id");
CREATE INDEX "attendance_marks_enrollment_id_idx" ON "attendance_marks" ("enrollment_id");
CREATE UNIQUE INDEX "attendance_marks_roll_id_enrollment_id_key" ON "attendance_marks" ("roll_id","enrollment_id");
CREATE UNIQUE INDEX "attendance_rolls_class_id_day_slot_key" ON "attendance_rolls" ("class_id","day","slot");
CREATE UNIQUE INDEX "attendance_rolls_school_id_class_id_id_key" ON "attendance_rolls" ("school_id","class_id","id");
CREATE INDEX "attendance_rolls_school_id_day_idx" ON "attendance_rolls" ("school_id","day");
CREATE UNIQUE INDEX "class_sessions_place_key" ON "class_sessions" ("class_subject_id","day","slot","grade_key") NULLS NOT DISTINCT;
CREATE INDEX "class_sessions_school_id_day_idx" ON "class_sessions" ("school_id","day");
CREATE UNIQUE INDEX "class_subjects_class_id_subject_key_key" ON "class_subjects" ("class_id","subject_key");
CREATE UNIQUE INDEX "class_subjects_school_id_class_id_id_key" ON "class_subjects" ("school_id","class_id","id");
CREATE UNIQUE INDEX "class_subjects_school_id_id_key" ON "class_subjects" ("school_id","id");
CREATE INDEX "concerns_open_idx" ON "concerns" ("school_id") WHERE (closed_at IS NULL);
CREATE UNIQUE INDEX "concerns_open_key" ON "concerns" ("person_id","why") WHERE ((closed_at IS NULL) AND (next_step IS NULL));
CREATE INDEX "concerns_person_id_idx" ON "concerns" ("person_id");
CREATE INDEX "contacts_address_school_id_idx" ON "contacts" ("address","school_id");
CREATE UNIQUE INDEX "contacts_person_id_channel_address_key" ON "contacts" ("person_id","channel","address");
CREATE UNIQUE INDEX "contacts_school_id_id_key" ON "contacts" ("school_id","id");
CREATE INDEX "curriculum_frameworks_publisher_id_idx" ON "curriculum_frameworks" ("publisher_id");
CREATE UNIQUE INDEX "curriculum_frameworks_school_id_id_key" ON "curriculum_frameworks" ("school_id","id");
CREATE UNIQUE INDEX "curriculum_frameworks_school_id_publisher_name_version_key" ON "curriculum_frameworks" ("school_id","publisher","name","version");
CREATE UNIQUE INDEX "curriculum_item_lessons_item_id_lesson_id_key" ON "curriculum_item_lessons" ("item_id","lesson_id");
CREATE INDEX "curriculum_item_lessons_lesson_id_idx" ON "curriculum_item_lessons" ("lesson_id");
CREATE UNIQUE INDEX "curriculum_item_skills_item_id_skill_id_key" ON "curriculum_item_skills" ("item_id","skill_id");
CREATE INDEX "curriculum_item_skills_skill_id_idx" ON "curriculum_item_skills" ("skill_id");
CREATE INDEX "curriculum_items_framework_id_position_idx" ON "curriculum_items" ("framework_id","position");
CREATE UNIQUE INDEX "curriculum_items_framework_id_publisher_id_key" ON "curriculum_items" ("framework_id","publisher_id");
CREATE INDEX "curriculum_items_parent_id_idx" ON "curriculum_items" ("parent_id");
CREATE UNIQUE INDEX "curriculum_items_school_id_id_key" ON "curriculum_items" ("school_id","id");
CREATE INDEX "enrollments_beside_id_idx" ON "enrollments" ("beside_id");
CREATE INDEX "enrollments_class_id_number_idx" ON "enrollments" ("class_id","number");
CREATE UNIQUE INDEX "enrollments_open_main_key" ON "enrollments" ("person_id") WHERE ((kind = 'main'::"EnrollmentKind") AND (ends_on IS NULL));
CREATE UNIQUE INDEX "enrollments_open_number_key" ON "enrollments" ("class_id","number") WHERE ((number IS NOT NULL) AND (ends_on IS NULL));
CREATE INDEX "enrollments_person_id_idx" ON "enrollments" ("person_id");
CREATE UNIQUE INDEX "enrollments_school_id_class_id_id_key" ON "enrollments" ("school_id","class_id","id");
CREATE UNIQUE INDEX "enrollments_school_id_class_id_id_person_id_key" ON "enrollments" ("school_id","class_id","id","person_id");
CREATE UNIQUE INDEX "enrollments_school_id_id_key" ON "enrollments" ("school_id","id");
CREATE INDEX "guardians_adult_id_idx" ON "guardians" ("adult_id");
CREATE INDEX "guardians_asked_idx" ON "guardians" ("school_id") WHERE (asked IS NOT NULL);
CREATE UNIQUE INDEX "guardians_child_id_adult_id_key" ON "guardians" ("child_id","adult_id");
CREATE INDEX "mark_columns_assignment_id_idx" ON "mark_columns" ("assignment_id");
CREATE UNIQUE INDEX "mark_columns_class_subject_id_key_key" ON "mark_columns" ("class_subject_id","key");
CREATE UNIQUE INDEX "mark_columns_school_id_class_id_id_key" ON "mark_columns" ("school_id","class_id","id");
CREATE UNIQUE INDEX "marks_column_id_enrollment_id_key" ON "marks" ("column_id","enrollment_id");
CREATE INDEX "marks_enrollment_id_idx" ON "marks" ("enrollment_id");
CREATE UNIQUE INDEX "masteries_person_id_skill_id_key" ON "masteries" ("person_id","skill_id");
CREATE INDEX "masteries_school_id_skill_id_idx" ON "masteries" ("school_id","skill_id");
CREATE INDEX "masteries_skill_id_idx" ON "masteries" ("skill_id");
CREATE INDEX "meeting_slots_child_id_idx" ON "meeting_slots" ("child_id");
CREATE INDEX "meeting_slots_taken_by_id_idx" ON "meeting_slots" ("taken_by_id");
CREATE UNIQUE INDEX "meeting_slots_teacher_id_starts_at_key" ON "meeting_slots" ("teacher_id","starts_at");
CREATE UNIQUE INDEX "message_deliveries_message_id_person_id_key" ON "message_deliveries" ("message_id","person_id");
CREATE INDEX "message_deliveries_person_id_created_at_idx" ON "message_deliveries" ("person_id","created_at");
CREATE UNIQUE INDEX "message_deliveries_school_id_id_key" ON "message_deliveries" ("school_id","id");
CREATE INDEX "message_deliveries_talk_id_idx" ON "message_deliveries" ("talk_id");
CREATE UNIQUE INDEX "official_schools_authority_number_key" ON "official_schools" ("authority","number");
CREATE INDEX "official_schools_search_name_idx" ON "official_schools" USING gin ("search_name" gin_trgm_ops);
CREATE INDEX "own_lessons_school_id_idx" ON "own_lessons" ("school_id");
CREATE INDEX "person_notes_alerts_idx" ON "person_notes" ("person_id") WHERE is_alert;
CREATE INDEX "person_notes_person_id_happened_on_idx" ON "person_notes" ("person_id","happened_on");
CREATE INDEX "reading_texts_language_level_idx" ON "reading_texts" ("language","level");
CREATE UNIQUE INDEX "reading_texts_school_id_key_key" ON "reading_texts" ("school_id","key");
CREATE INDEX "record_holds_person_id_idx" ON "record_holds" ("person_id");
CREATE INDEX "record_holds_school_id_until_idx" ON "record_holds" ("school_id","until");
CREATE INDEX "result_tallies_school_id_month_idx" ON "result_tallies" ("school_id","month");
CREATE INDEX "result_tallies_school_id_round_test_id_idx" ON "result_tallies" ("school_id","round_test_id");
CREATE UNIQUE INDEX "round_tests_round_id_grade_key_subject_key_key" ON "round_tests" ("round_id","grade_key","subject_key");
CREATE UNIQUE INDEX "school_admissions_open_key" ON "school_admissions" ("school_id") WHERE ((colleague_said_no_at IS NULL) AND (refused_at IS NULL) AND (stopped_at IS NULL));
CREATE INDEX "school_admissions_school_id_idx" ON "school_admissions" ("school_id");
CREATE UNIQUE INDEX "school_agreements_school_id_version_key" ON "school_agreements" ("school_id","version");
CREATE INDEX "school_agreements_waiting_idx" ON "school_agreements" ("created_at") WHERE ((checked_at IS NULL) AND (refused_at IS NULL));
CREATE UNIQUE INDEX "school_classes_school_id_id_key" ON "school_classes" ("school_id","id");
CREATE UNIQUE INDEX "school_classes_year_id_name_key" ON "school_classes" ("year_id","name");
CREATE UNIQUE INDEX "school_consents_person_id_purpose_key" ON "school_consents" ("person_id","purpose");
CREATE INDEX "school_dues_due_at_idx" ON "school_dues" ("due_at");
CREATE UNIQUE INDEX "school_dues_school_id_kind_row_id_key" ON "school_dues" ("school_id","kind","row_id");
CREATE INDEX "school_history_actor_id_created_at_idx" ON "school_history" ("actor_id","created_at");
CREATE INDEX "school_history_person_id_created_at_idx" ON "school_history" ("person_id","created_at");
CREATE INDEX "school_history_school_id_created_at_idx" ON "school_history" ("school_id","created_at");
CREATE INDEX "school_history_target_id_idx" ON "school_history" ("target_id");
CREATE INDEX "school_imports_school_id_created_at_idx" ON "school_imports" ("school_id","created_at");
CREATE UNIQUE INDEX "school_join_asks_school_id_user_id_key" ON "school_join_asks" ("school_id","user_id");
CREATE INDEX "school_keys_class_id_idx" ON "school_keys" ("class_id");
CREATE UNIQUE INDEX "school_keys_digest_key" ON "school_keys" ("digest");
CREATE INDEX "school_keys_enrollment_id_idx" ON "school_keys" ("enrollment_id");
CREATE UNIQUE INDEX "school_keys_live_pictures_key" ON "school_keys" ("enrollment_id") WHERE ((kind = 'pictures'::"SchoolKeyKind") AND (stopped_at IS NULL));
CREATE INDEX "school_keys_person_id_idx" ON "school_keys" ("person_id");
CREATE INDEX "school_keys_phone_idx" ON "school_keys" ("phone");
CREATE UNIQUE INDEX "school_keys_school_id_id_key" ON "school_keys" ("school_id","id");
CREATE INDEX "school_logins_person_id_idx" ON "school_logins" ("person_id");
CREATE INDEX "school_logins_school_id_idx" ON "school_logins" ("school_id");
CREATE UNIQUE INDEX "school_logins_user_id_school_id_key" ON "school_logins" ("user_id","school_id");
CREATE INDEX "school_messages_about_id_idx" ON "school_messages" ("about_id");
CREATE INDEX "school_messages_absence_id_idx" ON "school_messages" ("absence_id");
CREATE INDEX "school_messages_school_id_created_at_idx" ON "school_messages" ("school_id","created_at");
CREATE UNIQUE INDEX "school_messages_school_id_id_key" ON "school_messages" ("school_id","id");
CREATE INDEX "school_messages_sender_id_created_at_idx" ON "school_messages" ("sender_id","created_at");
CREATE INDEX "school_messages_thread_id_idx" ON "school_messages" ("thread_id");
CREATE INDEX "school_people_merged_into_id_idx" ON "school_people" ("merged_into_id");
CREATE UNIQUE INDEX "school_people_school_id_id_key" ON "school_people" ("school_id","id");
CREATE UNIQUE INDEX "school_people_school_id_official_number_digest_key" ON "school_people" ("school_id","official_number_digest");
CREATE INDEX "school_people_school_id_search_name_idx" ON "school_people" ("school_id","search_name");
CREATE INDEX "school_receipts_created_at_idx" ON "school_receipts" ("created_at");
CREATE INDEX "school_receipts_held_idx" ON "school_receipts" ("school_id") WHERE (outcome = 'held'::"ReceiptOutcome");
CREATE UNIQUE INDEX "school_receipts_person_id_key_key" ON "school_receipts" ("person_id","key");
CREATE INDEX "school_roles_class_id_idx" ON "school_roles" ("class_id");
CREATE INDEX "school_roles_class_subject_id_idx" ON "school_roles" ("class_subject_id");
CREATE UNIQUE INDEX "school_roles_open_key" ON "school_roles" ("person_id","role","reach","class_id","class_subject_id","student_id") NULLS NOT DISTINCT WHERE (ends_at IS NULL);
CREATE INDEX "school_roles_person_id_idx" ON "school_roles" ("person_id");
CREATE INDEX "school_roles_school_id_role_idx" ON "school_roles" ("school_id","role");
CREATE INDEX "school_roles_student_id_idx" ON "school_roles" ("student_id");
CREATE INDEX "school_sessions_contact_id_idx" ON "school_sessions" ("contact_id");
CREATE INDEX "school_sessions_email_id_idx" ON "school_sessions" ("email_id");
CREATE INDEX "school_sessions_ends_at_idx" ON "school_sessions" ("ends_at");
CREATE INDEX "school_sessions_key_id_idx" ON "school_sessions" ("key_id");
CREATE INDEX "school_sessions_person_id_idx" ON "school_sessions" ("person_id");
CREATE UNIQUE INDEX "school_sessions_student_key" ON "school_sessions" ("token_digest") WHERE (kind = 'student'::"SchoolSessionKind");
CREATE UNIQUE INDEX "school_sessions_token_digest_school_id_person_id_key" ON "school_sessions" ("token_digest","school_id","person_id");
CREATE INDEX "school_town_asks_town_id_idx" ON "school_town_asks" ("town_id");
CREATE UNIQUE INDEX "school_town_asks_school_id_town_id_key" ON "school_town_asks" ("school_id","town_id");
CREATE UNIQUE INDEX "school_years_school_id_id_key" ON "school_years" ("school_id","id");
CREATE UNIQUE INDEX "school_years_school_id_name_key" ON "school_years" ("school_id","name");
CREATE UNIQUE INDEX "schools_confirmed_official_school_key" ON "schools" ("official_school_id") WHERE (confirmed_at IS NOT NULL);
CREATE INDEX "schools_official_school_id_idx" ON "schools" ("official_school_id");
CREATE INDEX "schools_parent_id_idx" ON "schools" ("parent_id");
CREATE UNIQUE INDEX "student_courses_person_id_course_id_key" ON "student_courses" ("person_id","course_id");
CREATE UNIQUE INDEX "student_emails_address_school_id_key" ON "student_emails" ("address","school_id");
CREATE INDEX "student_emails_person_id_idx" ON "student_emails" ("person_id");
CREATE UNIQUE INDEX "student_emails_school_id_id_key" ON "student_emails" ("school_id","id");
CREATE UNIQUE INDEX "student_words_person_id_word_id_key" ON "student_words" ("person_id","word_id");
CREATE INDEX "student_words_person_id_language_due_on_idx" ON "student_words" ("person_id","language","due_on");
CREATE INDEX "teaching_plans_item_ids_idx" ON "teaching_plans" USING gin ("item_ids");
CREATE UNIQUE INDEX "teaching_plans_version_key" ON "teaching_plans" ("school_id","items_key","stage","language","version") NULLS NOT DISTINCT;
CREATE INDEX "term_results_class_id_idx" ON "term_results" ("class_id");
CREATE UNIQUE INDEX "term_results_place_key" ON "term_results" ("enrollment_id","class_subject_id","term_key") NULLS NOT DISTINCT;
CREATE UNIQUE INDEX "test_rounds_school_id_id_key" ON "test_rounds" ("school_id","id");
CREATE UNIQUE INDEX "training_lessons_person_id_lesson_id_key" ON "training_lessons" ("person_id","lesson_id");
CREATE INDEX "training_lessons_school_id_person_id_idx" ON "training_lessons" ("school_id","person_id");
CREATE INDEX "work_answers_assignment_id_question_key_idx" ON "work_answers" ("assignment_id","question_key");
CREATE INDEX "work_answers_person_id_skill_id_answered_at_idx" ON "work_answers" ("person_id","skill_id","answered_at");
CREATE UNIQUE INDEX "work_answers_school_id_submission_id_key" ON "work_answers" ("school_id","submission_id");
CREATE INDEX "work_answers_skill_id_idx" ON "work_answers" ("skill_id");
CREATE INDEX "work_answers_waiting_idx" ON "work_answers" ("assignment_id") WHERE (verdict = 'waiting'::"AnswerVerdict");
CREATE UNIQUE INDEX "work_answers_work_id_question_key_round_key" ON "work_answers" ("work_id","question_key","round");
CREATE UNIQUE INDEX "works_assignment_id_enrollment_id_try_key" ON "works" ("assignment_id","enrollment_id","try");
CREATE UNIQUE INDEX "works_assignment_id_sheet_key" ON "works" ("assignment_id","sheet");
CREATE INDEX "works_enrollment_id_updated_at_idx" ON "works" ("enrollment_id","updated_at");
CREATE INDEX "works_handed_in_idx" ON "works" ("class_id") WHERE (state = 'handedIn'::"WorkState");
CREATE UNIQUE INDEX "works_school_id_assignment_id_id_person_id_key" ON "works" ("school_id","assignment_id","id","person_id");
CREATE UNIQUE INDEX "writing_tasks_version_key" ON "writing_tasks" ("school_id","item_id","stage","language","version") NULLS NOT DISTINCT;
ALTER TABLE "contract_payments" ADD CONSTRAINT "contract_payments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "organization_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "absences" ADD CONSTRAINT "absences_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_id","class_subject_id") REFERENCES "class_subjects"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id","class_id","enrollment_id") REFERENCES "enrollments"("school_id","class_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_marks" ADD CONSTRAINT "attendance_marks_school_id_class_id_roll_id_fkey" FOREIGN KEY ("school_id","class_id","roll_id") REFERENCES "attendance_rolls"("school_id","class_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attendance_rolls" ADD CONSTRAINT "attendance_rolls_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_id","class_subject_id") REFERENCES "class_subjects"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_rolls" ADD CONSTRAINT "attendance_rolls_school_id_class_id_fkey" FOREIGN KEY ("school_id","class_id") REFERENCES "school_classes"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_school_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_subject_id") REFERENCES "class_subjects"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_class_id_fkey" FOREIGN KEY ("school_id","class_id") REFERENCES "school_classes"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "concerns" ADD CONSTRAINT "concerns_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "curriculum_item_lessons" ADD CONSTRAINT "curriculum_item_lessons_school_id_item_id_fkey" FOREIGN KEY ("school_id","item_id") REFERENCES "curriculum_items"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "curriculum_item_skills" ADD CONSTRAINT "curriculum_item_skills_school_id_item_id_fkey" FOREIGN KEY ("school_id","item_id") REFERENCES "curriculum_items"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "curriculum_items" ADD CONSTRAINT "curriculum_items_school_id_framework_id_fkey" FOREIGN KEY ("school_id","framework_id") REFERENCES "curriculum_frameworks"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "curriculum_items" ADD CONSTRAINT "curriculum_items_school_id_parent_id_fkey" FOREIGN KEY ("school_id","parent_id") REFERENCES "curriculum_items"("school_id","id") ON UPDATE CASCADE;
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_class_id_beside_id_fkey" FOREIGN KEY ("school_id","class_id","beside_id") REFERENCES "enrollments"("school_id","class_id","id") ON UPDATE CASCADE;
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_class_id_fkey" FOREIGN KEY ("school_id","class_id") REFERENCES "school_classes"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_school_id_adult_id_fkey" FOREIGN KEY ("school_id","adult_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_school_id_child_id_fkey" FOREIGN KEY ("school_id","child_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mark_columns" ADD CONSTRAINT "mark_columns_school_id_assignment_id_fkey" FOREIGN KEY ("school_id","assignment_id") REFERENCES "assignments"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "mark_columns" ADD CONSTRAINT "mark_columns_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_id","class_subject_id") REFERENCES "class_subjects"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "marks" ADD CONSTRAINT "marks_school_id_class_id_column_id_fkey" FOREIGN KEY ("school_id","class_id","column_id") REFERENCES "mark_columns"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "marks" ADD CONSTRAINT "marks_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id","class_id","enrollment_id") REFERENCES "enrollments"("school_id","class_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "masteries" ADD CONSTRAINT "masteries_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_school_id_child_id_fkey" FOREIGN KEY ("school_id","child_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_school_id_teacher_id_fkey" FOREIGN KEY ("school_id","teacher_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_school_id_message_id_fkey" FOREIGN KEY ("school_id","message_id") REFERENCES "school_messages"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "person_notes" ADD CONSTRAINT "person_notes_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "record_holds" ADD CONSTRAINT "record_holds_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "record_holds" ADD CONSTRAINT "record_holds_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "round_tests" ADD CONSTRAINT "round_tests_school_id_round_id_fkey" FOREIGN KEY ("school_id","round_id") REFERENCES "test_rounds"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_admissions" ADD CONSTRAINT "school_admissions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_admissions" ADD CONSTRAINT "school_admissions_official_school_id_fkey" FOREIGN KEY ("official_school_id") REFERENCES "official_schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "school_agreements" ADD CONSTRAINT "school_agreements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_classes" ADD CONSTRAINT "school_classes_school_id_year_id_fkey" FOREIGN KEY ("school_id","year_id") REFERENCES "school_years"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_consents" ADD CONSTRAINT "school_consents_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_dues" ADD CONSTRAINT "school_dues_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_imports" ADD CONSTRAINT "school_imports_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_join_asks" ADD CONSTRAINT "school_join_asks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_class_id_fkey" FOREIGN KEY ("school_id","class_id") REFERENCES "school_classes"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id","enrollment_id") REFERENCES "enrollments"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_keys" ADD CONSTRAINT "school_keys_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_about_id_fkey" FOREIGN KEY ("school_id","about_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_absence_id_fkey" FOREIGN KEY ("school_id","absence_id") REFERENCES "absences"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_sender_id_fkey" FOREIGN KEY ("school_id","sender_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_messages" ADD CONSTRAINT "school_messages_school_id_thread_id_fkey" FOREIGN KEY ("school_id","thread_id") REFERENCES "school_messages"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_people" ADD CONSTRAINT "school_people_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_people" ADD CONSTRAINT "school_people_school_id_merged_into_id_fkey" FOREIGN KEY ("school_id","merged_into_id") REFERENCES "school_people"("school_id","id") ON UPDATE CASCADE;
ALTER TABLE "school_receipts" ADD CONSTRAINT "school_receipts_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_class_id_fkey" FOREIGN KEY ("school_id","class_id") REFERENCES "school_classes"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_subject_id") REFERENCES "class_subjects"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_roles" ADD CONSTRAINT "school_roles_school_id_student_id_fkey" FOREIGN KEY ("school_id","student_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_contact_id_fkey" FOREIGN KEY ("school_id","contact_id") REFERENCES "contacts"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_email_id_fkey" FOREIGN KEY ("school_id","email_id") REFERENCES "student_emails"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_key_id_fkey" FOREIGN KEY ("school_id","key_id") REFERENCES "school_keys"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_town_asks" ADD CONSTRAINT "school_town_asks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_town_asks" ADD CONSTRAINT "school_town_asks_town_id_fkey" FOREIGN KEY ("town_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_years" ADD CONSTRAINT "school_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "schools" ADD CONSTRAINT "schools_official_school_id_fkey" FOREIGN KEY ("official_school_id") REFERENCES "official_schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "schools" ADD CONSTRAINT "schools_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_emails" ADD CONSTRAINT "student_emails_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_words" ADD CONSTRAINT "student_words_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_school_id_class_id_class_subject_id_fkey" FOREIGN KEY ("school_id","class_id","class_subject_id") REFERENCES "class_subjects"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_school_id_class_id_enrollment_id_fkey" FOREIGN KEY ("school_id","class_id","enrollment_id") REFERENCES "enrollments"("school_id","class_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "test_rounds" ADD CONSTRAINT "test_rounds_school_id_before_id_fkey" FOREIGN KEY ("school_id","before_id") REFERENCES "test_rounds"("school_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "training_lessons" ADD CONSTRAINT "training_lessons_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "work_answers" ADD CONSTRAINT "work_answers_school_id_assignment_id_work_id_person_id_fkey" FOREIGN KEY ("school_id","assignment_id","work_id","person_id") REFERENCES "works"("school_id","assignment_id","id","person_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "works" ADD CONSTRAINT "works_school_id_class_id_assignment_id_fkey" FOREIGN KEY ("school_id","class_id","assignment_id") REFERENCES "assignments"("school_id","class_id","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "works" ADD CONSTRAINT "works_school_id_class_id_enrollment_id_person_id_fkey" FOREIGN KEY ("school_id","class_id","enrollment_id","person_id") REFERENCES "enrollments"("school_id","class_id","id","person_id") ON DELETE CASCADE ON UPDATE CASCADE;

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
SELECT protect_school_table('student_emails');
SELECT protect_school_table('student_courses');
SELECT protect_school_table('student_words');
SELECT protect_school_table('school_consents');
SELECT protect_school_table('person_notes');
SELECT protect_school_table('school_imports');
SELECT protect_school_table('school_join_asks');
SELECT protect_school_table('school_years');
SELECT protect_school_table('school_classes');
SELECT protect_school_table('class_subjects');
SELECT protect_school_table('enrollments');
SELECT protect_school_table('class_sessions');
SELECT protect_school_table('own_lessons');
SELECT protect_school_table('assignments');
SELECT protect_school_table('test_rounds');
SELECT protect_school_table('round_tests');
SELECT protect_school_table('result_tallies');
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
SELECT protect_school_table('training_lessons');
SELECT protect_school_table('record_holds');

-- Added to and read, never changed.
SELECT protect_school_table('school_history', 'SELECT, INSERT');

-- Everyone reads what's shared, and a school's own curriculum is only its own.
SELECT protect_school_table('curriculum_frameworks', is_library => TRUE);
SELECT protect_school_table('curriculum_items', is_library => TRUE);
SELECT protect_school_table('curriculum_item_skills', is_library => TRUE);
SELECT protect_school_table('curriculum_item_lessons', is_library => TRUE);
SELECT protect_school_table('teaching_plans', is_library => TRUE);
SELECT protect_school_table('writing_tasks', is_library => TRUE);
SELECT protect_school_table('reading_texts', is_library => TRUE);

-- Lookup tables stay the ordinary connection's, since they're read before we know the school. A change to a
-- school's records gets only the rights it needs on them, for that school. Who's confirmed and which network a
-- school is in are never among them.
ALTER TABLE official_schools ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON official_schools FOR SELECT TO zoonk_schools USING (TRUE);
GRANT SELECT ON official_schools TO zoonk_schools;

ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON schools FOR SELECT TO zoonk_schools
  USING (id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_update ON schools FOR UPDATE TO zoonk_schools
  USING (id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, UPDATE (name, crest_url, color, town, time_zone, settings, ai_stop, updated_at) ON schools TO zoonk_schools;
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

-- How our team checked who signed, and which of us did, stays with our team.
GRANT SELECT (id, school_id, version, accepted_at, accepted_by_id, accepted_by_name, accepted_as, checked_at, refused_at, created_at, updated_at),
  INSERT (school_id, version, accepted_at, accepted_by_id, accepted_by_name, accepted_as, created_at, updated_at)
  ON school_agreements TO zoonk_schools;

-- A teacher alone asks for their students to be let in. They write only what they say, and only until they agree. Their
-- address once a code proved it, the colleague's own answer and ours are the ordinary connection's, so no change of the
-- teacher's can make one up.
CREATE POLICY school_read ON school_admissions FOR SELECT TO zoonk_schools
  USING (school_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_insert ON school_admissions FOR INSERT TO zoonk_schools
  WITH CHECK (school_id = (SELECT current_setting('app.school_id')::uuid)
    AND EXISTS (SELECT 1 FROM schools own WHERE own.id = school_id AND own.kind = 'solo'));
CREATE POLICY school_update ON school_admissions FOR UPDATE TO zoonk_schools
  USING (school_id = (SELECT current_setting('app.school_id')::uuid) AND accepted_at IS NULL)
  WITH CHECK (school_id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT (id, school_id, asked_by_id, official_school_id, school_name, school_town, email, colleague_name, colleague_email,
    colleague_id, version, accepted_at, accepted_by_name, colleague_said_yes_at, colleague_said_no_at, approved_at,
    refused_at, stopped_at, created_at, updated_at),
  INSERT (school_id, asked_by_id, official_school_id, school_name, school_town, created_at, updated_at),
  UPDATE (official_school_id, school_name, school_town, colleague_name, colleague_email, colleague_id, version,
    accepted_at, accepted_by_name, updated_at)
  ON school_admissions TO zoonk_schools;

-- Until we know who answers for a school, and have read its place's privacy law, it's a practice space:
-- first names or numbers, and no birth date, official number, photo, family, health note or way for a child
-- to sign in, added or changed. `inSchools` says which it is, so no way in can forget to ask.
--
-- A teacher alone whom our team approved lets their own students in: their keys, their sessions and their own emails.
-- `app.admits_students` opens those three and nothing else.
SET ROLE zoonk_schools_owner;

CREATE POLICY school_records ON school_people AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL AND home_address IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON school_people AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL AND home_address IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON guardians AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON school_consents AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records ON person_notes AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK (area = 'notes' OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON person_notes AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK (area = 'notes' OR (SELECT current_setting('app.keeps_records')) = 'on');

-- It reaches its staff, to invite them, and never a student or a family.
CREATE POLICY school_records ON contacts AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR EXISTS (SELECT 1 FROM school_roles WHERE school_roles.person_id = contacts.person_id));
CREATE POLICY school_records_update ON contacts AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR EXISTS (SELECT 1 FROM school_roles WHERE school_roles.person_id = contacts.person_id));

CREATE POLICY school_records ON student_emails AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR (SELECT current_setting('app.admits_students', true)) = 'on');

RESET ROLE;

-- It holds no child's key. A board's opens what's on a wall, and names nobody.
CREATE POLICY school_records ON school_keys AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind IN ('classCode', 'card', 'pictures') AND (SELECT current_setting('app.admits_students', true)) = 'on'));
CREATE POLICY school_records_update ON school_keys AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind IN ('classCode', 'card', 'pictures') AND (SELECT current_setting('app.admits_students', true)) = 'on'));
CREATE POLICY school_records ON school_sessions AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind = 'student' AND (SELECT current_setting('app.admits_students', true)) = 'on'));

SET ROLE zoonk_schools_owner;

-- Two skills that turn out to be one are merged by the ordinary connection, which can't open a school's
-- table. This runs as their owner and moves only the skill's id, in every school at once.
CREATE FUNCTION move_school_skill(duplicate UUID, survivor UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM curriculum_item_skills link USING curriculum_item_skills kept
  WHERE link.skill_id = duplicate AND kept.skill_id = survivor AND kept.item_id = link.item_id;
  UPDATE curriculum_item_skills SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;

  -- The row with more practice behind it is the one that's kept.
  DELETE FROM masteries known USING masteries other
  WHERE known.person_id = other.person_id AND known.skill_id IN (duplicate, survivor)
    AND other.skill_id IN (duplicate, survivor) AND other.skill_id <> known.skill_id
    AND (other.reps > known.reps OR (other.reps = known.reps AND other.skill_id = survivor));
  UPDATE masteries SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;

  UPDATE work_answers SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;
END $$;

REVOKE EXECUTE ON FUNCTION move_school_skill(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION move_school_skill(UUID, UUID) TO SESSION_USER;

-- A family that types the phone or email their school has comes with no school. The ordinary connection can't
-- open a school's contacts, so this says only which schools have that very address, and never whose it is.
CREATE FUNCTION find_schools_with_address(typed TEXT) RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT school_id FROM contacts WHERE address = typed;
$$;

REVOKE EXECUTE ON FUNCTION find_schools_with_address(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_schools_with_address(TEXT) TO SESSION_USER;

-- The same for a student who types their own email.
CREATE FUNCTION find_schools_with_student_email(typed TEXT) RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT school_id FROM student_emails WHERE address = typed;
$$;

REVOKE EXECUTE ON FUNCTION find_schools_with_student_email(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_schools_with_student_email(TEXT) TO SESSION_USER;

RESET ROLE;

-- The school and the town see an ask. Only a town our team confirmed asks, and only for itself. What becomes of it is
-- the school's: the town can't delete one to ask again, nor write one that says yes.
CREATE POLICY school_read ON school_town_asks FOR SELECT TO zoonk_schools
  USING (school_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[])
    OR town_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_insert ON school_town_asks FOR INSERT TO zoonk_schools
  WITH CHECK (accepted_by_id IS NULL AND ((town_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NULL
      AND EXISTS (SELECT 1 FROM schools town
        WHERE town.id = town_id AND town.kind = 'network' AND town.confirmed_at IS NOT NULL))
    OR (school_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NOT NULL)));
CREATE POLICY school_update ON school_town_asks FOR UPDATE TO zoonk_schools
  USING (school_id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (school_id = (SELECT current_setting('app.school_id')::uuid));
CREATE POLICY school_delete ON school_town_asks FOR DELETE TO zoonk_schools
  USING (school_id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, INSERT, DELETE, UPDATE (accepted_by_id, refused_at, updated_at) ON school_town_asks TO zoonk_schools;

-- Everything that touches a table that was already here comes last, since each stays locked until this ends, and it
-- goes to the database in one piece. `ai_calls` is first: its index reads every row, and the others would wait for it.
ALTER TABLE "ai_calls" ADD COLUMN "content_writing_id" uuid;
CREATE INDEX "ai_calls_content_writing_id_idx" ON "ai_calls" ("content_writing_id") WHERE (content_writing_id IS NOT NULL);
ALTER TABLE "certificates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "certificates" ADD COLUMN "holder_id" uuid;
ALTER TABLE "certificates" ADD COLUMN "issuer_id" uuid;
ALTER TABLE "certificates" ADD COLUMN "issuer_name" text;
ALTER TABLE "certificates" ADD COLUMN "public_name" text;
ALTER TABLE "courses" ADD COLUMN "curriculum_id" uuid;
ALTER TABLE "courses" ADD COLUMN "grade_key" text;
ALTER TABLE "courses" ADD COLUMN "is_training" boolean DEFAULT false NOT NULL;
ALTER TABLE "courses" ADD COLUMN "stage" "ContentStage";
ALTER TABLE "courses" ADD COLUMN "subject_key" text;
ALTER TABLE "library_lessons" ADD COLUMN "stage" "ContentStage";
ALTER TABLE "items" ADD COLUMN "stage" "ContentStage";
ALTER TABLE "certificates" ALTER COLUMN "user_id" DROP NOT NULL;
CREATE UNIQUE INDEX "certificates_holder_id_kind_key_key" ON "certificates" ("holder_id","kind","key");
CREATE INDEX "certificates_issuer_id_idx" ON "certificates" ("issuer_id");
CREATE INDEX "content_fixes_status_decided_at_idx" ON "content_fixes" ("status","decided_at");
CREATE INDEX "courses_curriculum_idx" ON "courses" ("curriculum_id","grade_key","subject_key","language") WHERE (curriculum_id IS NOT NULL);
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_logins" ADD CONSTRAINT "school_logins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "schools" ADD CONSTRAINT "schools_id_fkey" FOREIGN KEY ("id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- It names a lesson and a version, and no school.
ALTER TABLE lesson_pins ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON lesson_pins FOR SELECT TO zoonk_schools USING (TRUE);
CREATE POLICY school_insert ON lesson_pins FOR INSERT TO zoonk_schools WITH CHECK (TRUE);
CREATE POLICY school_update ON lesson_pins FOR UPDATE TO zoonk_schools USING (TRUE) WITH CHECK (TRUE);
GRANT SELECT, INSERT, UPDATE (until, updated_at) ON lesson_pins TO zoonk_schools;

-- A question keeps the skill it was given with. A school's answer reads what that skill is called now.
GRANT SELECT (id, merged_into_id) ON skills TO zoonk_schools;

-- What a school or a network signed, for whoever handles its money. Our notes, who we call and why a contract
-- ended stay ours, and nothing here is theirs to change.
ALTER TABLE organization_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON organization_contracts FOR SELECT TO zoonk_schools
  USING (product = 'schools' AND organization_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
GRANT SELECT (id, product, state, organization_id, covered_ids, people, price, price_unit, currency, starts_on, ends_on, pay_how, pay_every_months, order_number, file_url, file_name, subscription_id, given_at, created_at, updated_at)
  ON organization_contracts TO zoonk_schools;

ALTER TABLE contract_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON contract_payments FOR SELECT TO zoonk_schools
  USING (contract_id IN (SELECT id FROM organization_contracts));
GRANT SELECT (id, contract_id, due_on, amount, paid_on, file_url, file_name, created_at, updated_at) ON contract_payments TO zoonk_schools;

-- A school reads and gives its own, and only the name on one can change: a certificate is never taken back.
ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON certificates FOR SELECT TO zoonk_schools
  USING (issuer_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_insert ON certificates FOR INSERT TO zoonk_schools
  WITH CHECK (user_id IS NULL AND issuer_id = (SELECT current_setting('app.school_id')::uuid));
CREATE POLICY school_update ON certificates FOR UPDATE TO zoonk_schools
  USING (issuer_id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (issuer_id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, INSERT, UPDATE (public_name) ON certificates TO zoonk_schools;
