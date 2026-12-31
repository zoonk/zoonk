ALTER TYPE "ContentPiece" ADD VALUE 'languageLesson' BEFORE 'ownLesson';
SET ROLE zoonk_schools_owner;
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
ALTER TABLE "class_subjects" ADD COLUMN "weekly" jsonb DEFAULT '[]' NOT NULL;
CREATE UNIQUE INDEX "student_courses_person_id_course_id_key" ON "student_courses" ("person_id","course_id");
CREATE UNIQUE INDEX "student_words_person_id_word_id_key" ON "student_words" ("person_id","word_id");
CREATE INDEX "student_words_person_id_language_due_on_idx" ON "student_words" ("person_id","language","due_on");
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_words" ADD CONSTRAINT "student_words_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
SELECT protect_school_table('student_courses');
SELECT protect_school_table('student_words');
RESET ROLE;
