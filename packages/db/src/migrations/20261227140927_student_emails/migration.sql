ALTER TABLE "school_sessions" ADD COLUMN "email_id" uuid;
CREATE INDEX "school_sessions_email_id_idx" ON "school_sessions" ("email_id");

SET ROLE zoonk_schools_owner;

CREATE TABLE "student_emails" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid DEFAULT ((current_setting('app.school_id'::text))::uuid) NOT NULL,
	"person_id" uuid NOT NULL,
	"address" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX "student_emails_address_school_id_key" ON "student_emails" ("address","school_id");
CREATE INDEX "student_emails_person_id_idx" ON "student_emails" ("person_id");
CREATE UNIQUE INDEX "student_emails_school_id_id_key" ON "student_emails" ("school_id","id");
ALTER TABLE "student_emails" ADD CONSTRAINT "student_emails_school_id_person_id_fkey" FOREIGN KEY ("school_id","person_id") REFERENCES "school_people"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT protect_school_table('student_emails');

-- A practice space has no way for a student to sign in.
CREATE POLICY school_records ON student_emails AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on');

-- A student who types their own email comes with no school, so this says only which schools wrote that very address
-- as a student's, and never whose it is.
CREATE FUNCTION find_schools_with_student_email(typed TEXT) RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT school_id FROM student_emails WHERE address = typed;
$$;

REVOKE EXECUTE ON FUNCTION find_schools_with_student_email(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_schools_with_student_email(TEXT) TO SESSION_USER;
GRANT REFERENCES ON student_emails TO SESSION_USER;

RESET ROLE;

ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_email_id_fkey" FOREIGN KEY ("school_id","email_id") REFERENCES "student_emails"("school_id","id") ON DELETE CASCADE ON UPDATE CASCADE;
