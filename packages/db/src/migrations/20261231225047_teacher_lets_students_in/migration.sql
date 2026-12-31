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
ALTER TABLE "schools" ADD COLUMN "admits_students_at" timestamp(3);
CREATE UNIQUE INDEX "school_admissions_open_key" ON "school_admissions" ("school_id") WHERE ((colleague_said_no_at IS NULL) AND (refused_at IS NULL) AND (stopped_at IS NULL));
CREATE INDEX "school_admissions_school_id_idx" ON "school_admissions" ("school_id");
ALTER TABLE "school_admissions" ADD CONSTRAINT "school_admissions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "school_admissions" ADD CONSTRAINT "school_admissions_official_school_id_fkey" FOREIGN KEY ("official_school_id") REFERENCES "official_schools"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "schools" ADD CONSTRAINT "schools_admits_students_check" CHECK (((admits_students_at IS NULL) OR (kind = 'solo')));

-- The teacher writes only what they say, and only until they agree. Their address once a code proved it, the
-- colleague's own answer and ours are the ordinary connection's, so no change of the teacher's can make one up.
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

-- A teacher alone whom our team approved lets their own students in: their keys, their sessions and their own emails.
-- `app.admits_students` opens those three and nothing else. Birth dates, families, photos, health, addresses and a
-- family's session still ask `app.keeps_records`.
ALTER POLICY school_records ON school_keys
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind IN ('classCode', 'card', 'pictures') AND (SELECT current_setting('app.admits_students', true)) = 'on'));
ALTER POLICY school_records_update ON school_keys
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind IN ('classCode', 'card', 'pictures') AND (SELECT current_setting('app.admits_students', true)) = 'on'));
ALTER POLICY school_records ON school_sessions
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR (kind = 'student' AND (SELECT current_setting('app.admits_students', true)) = 'on'));

SET ROLE zoonk_schools_owner;

ALTER POLICY school_records ON student_emails
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR (SELECT current_setting('app.admits_students', true)) = 'on');

RESET ROLE;
