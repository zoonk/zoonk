CREATE TYPE "PageRequestKind" AS ENUM('course', 'exam');
CREATE TYPE "PageRequestState" AS ENUM('making', 'ready', 'noNotice', 'failed');
CREATE TABLE "page_requests" (
	"country" varchar(2),
	"course_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"kind" "PageRequestKind" NOT NULL,
	"language" varchar(10) NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"notice_url" text,
	"owed_at" timestamp(3),
	"requested_by_id" uuid,
	"run_id" text,
	"state" "PageRequestState" DEFAULT 'making'::"PageRequestState" NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	CONSTRAINT "page_requests_kind_language_country_normalized_name_key" UNIQUE NULLS NOT DISTINCT("kind","language","country","normalized_name")
);
ALTER TABLE "localized_exam_skill_graphs" DROP CONSTRAINT "localized_exam_skill_graphs_primary_course_id_fkey";
DROP INDEX "localized_exam_skill_graphs_primary_course_id_idx";
ALTER TABLE "courses" ADD COLUMN "exam_blueprint_id" uuid;
CREATE UNIQUE INDEX "courses_exam_blueprint_id_language_key" ON "courses" ("exam_blueprint_id","language");
CREATE INDEX "page_requests_course_id_idx" ON "page_requests" ("course_id");
CREATE INDEX "page_requests_owed_at_idx" ON "page_requests" ("owed_at");
CREATE INDEX "page_requests_requested_by_id_idx" ON "page_requests" ("requested_by_id");
ALTER TABLE "courses" ADD CONSTRAINT "courses_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "page_requests" ADD CONSTRAINT "page_requests_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "page_requests" ADD CONSTRAINT "page_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- An exam's page now names its exam and holds no chapters, which an older exam course does: those are only in local data, and stay as ordinary courses.
UPDATE "courses" SET "format" = 'core' WHERE "format" = 'exam';
ALTER TABLE "courses" ADD CONSTRAINT "courses_exam_page_has_exam" CHECK (((format = 'exam'::"CourseFormat") = (exam_blueprint_id IS NOT NULL)));
