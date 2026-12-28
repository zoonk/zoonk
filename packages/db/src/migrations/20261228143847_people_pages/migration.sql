CREATE TYPE "InterestVerb" AS ENUM('read', 'watch', 'listen', 'play', 'do', 'use');
CREATE TYPE "ProfileRoleKind" AS ENUM('work', 'school');
CREATE TYPE "ReportOutcome" AS ENUM('removed', 'kept');
CREATE TYPE "ReportReason" AS ENUM('impersonation', 'offensive', 'spam', 'other');
CREATE TABLE "blocks" (
	"blocked_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid,
	CONSTRAINT "blocks_pkey" PRIMARY KEY("user_id","blocked_id")
);
CREATE TABLE "interests" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_shown" boolean NOT NULL,
	"line" text,
	"on_product_page" boolean DEFAULT false NOT NULL,
	"position" smallint NOT NULL,
	"product_id" uuid,
	"title" text NOT NULL,
	"user_id" uuid NOT NULL,
	"verb" "InterestVerb" NOT NULL
);
CREATE TABLE "past_usernames" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid,
	"username" text PRIMARY KEY
);
CREATE TABLE "profile_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_shown" boolean NOT NULL,
	"position" smallint NOT NULL,
	"url" text NOT NULL,
	"user_id" uuid NOT NULL
);
CREATE TABLE "profile_roles" (
	"confirmed_at" timestamp(3),
	"confirmed_by_id" uuid,
	"email_proved_at" timestamp(3),
	"ended_month" smallint,
	"ended_year" smallint,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_current" boolean NOT NULL,
	"is_shown" boolean NOT NULL,
	"kind" "ProfileRoleKind" NOT NULL,
	"line" text,
	"organization_id" uuid,
	"place_name" text NOT NULL,
	"started_month" smallint,
	"started_year" smallint,
	"title" text NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "profile_roles_dates_check" CHECK (((started_month IS NULL OR started_year IS NOT NULL) AND (ended_month IS NULL OR ended_year IS NOT NULL) AND (NOT is_current OR ended_year IS NULL)))
);
CREATE TABLE "profile_skill_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"project_id" uuid,
	"role_id" uuid,
	"skill_id" uuid NOT NULL,
	CONSTRAINT "profile_skill_uses_skill_id_work_key" UNIQUE NULLS NOT DISTINCT("skill_id","project_id","role_id"),
	CONSTRAINT "profile_skill_uses_one_work" CHECK ((num_nonnulls(project_id, role_id) = 1))
);
CREATE TABLE "profile_skills" (
	"certificate_id" uuid,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"is_shown" boolean NOT NULL,
	"name" text,
	"position" smallint NOT NULL,
	"shows_test" boolean DEFAULT false NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "profile_skills_one_source" CHECK ((num_nonnulls(name, certificate_id) = 1))
);
CREATE TABLE "profiles" (
	"adult_on" date,
	"contact" text,
	"cv_run_id" text,
	"is_searchable" boolean DEFAULT true NOT NULL,
	"language" varchar(10),
	"line" text,
	"mission_ended_at" timestamp(3),
	"place" text,
	"published_at" timestamp(3),
	"removed_at" timestamp(3),
	"removed_reason" "ReportReason",
	"shows_belt" boolean DEFAULT true NOT NULL,
	"shows_photo" boolean DEFAULT false NOT NULL,
	"user_id" uuid PRIMARY KEY,
	CONSTRAINT "profiles_removed_reason_check" CHECK (((removed_at IS NULL) = (removed_reason IS NULL)))
);
CREATE TABLE "projects" (
	"about" text,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"image_url" text,
	"is_shown" boolean NOT NULL,
	"line" text,
	"position" smallint NOT NULL,
	"role_id" uuid,
	"title" text NOT NULL,
	"url" text,
	"user_id" uuid NOT NULL
);
CREATE TABLE "reports" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid,
	"outcome" "ReportOutcome",
	"person_id" uuid,
	"project_id" uuid,
	"reason" "ReportReason" NOT NULL,
	"reporter_id" uuid,
	"resolved_at" timestamp(3),
	"resolved_by_id" uuid,
	"words" text,
	CONSTRAINT "reports_one_target" CHECK ((num_nonnulls(organization_id, person_id, project_id) = 1)),
	CONSTRAINT "reports_outcome_check" CHECK (((resolved_at IS NULL) = (outcome IS NULL)))
);
CREATE INDEX "blocks_blocked_id_idx" ON "blocks" ("blocked_id");
CREATE INDEX "interests_product_id_idx" ON "interests" ("product_id");
CREATE INDEX "interests_user_id_position_idx" ON "interests" ("user_id","position");
CREATE INDEX "past_usernames_user_id_idx" ON "past_usernames" ("user_id");
CREATE UNIQUE INDEX "profile_links_user_id_url_key" ON "profile_links" ("user_id","url");
CREATE INDEX "profile_roles_confirmed_by_id_idx" ON "profile_roles" ("confirmed_by_id");
CREATE INDEX "profile_roles_organization_id_idx" ON "profile_roles" ("organization_id");
CREATE INDEX "profile_roles_user_id_idx" ON "profile_roles" ("user_id");
CREATE INDEX "profile_skill_uses_project_id_idx" ON "profile_skill_uses" ("project_id");
CREATE INDEX "profile_skill_uses_role_id_idx" ON "profile_skill_uses" ("role_id");
CREATE INDEX "profile_skills_certificate_id_idx" ON "profile_skills" ("certificate_id");
CREATE UNIQUE INDEX "profile_skills_user_id_certificate_id_key" ON "profile_skills" ("user_id","certificate_id");
CREATE INDEX "profile_skills_user_id_position_idx" ON "profile_skills" ("user_id","position");
CREATE INDEX "projects_role_id_idx" ON "projects" ("role_id");
CREATE INDEX "projects_user_id_position_idx" ON "projects" ("user_id","position");
CREATE INDEX "reports_organization_id_idx" ON "reports" ("organization_id");
CREATE INDEX "reports_person_id_idx" ON "reports" ("person_id");
CREATE INDEX "reports_project_id_idx" ON "reports" ("project_id");
CREATE INDEX "reports_reporter_id_idx" ON "reports" ("reporter_id");
CREATE INDEX "reports_resolved_at_created_at_idx" ON "reports" ("resolved_at","created_at");
CREATE INDEX "reports_resolved_by_id_idx" ON "reports" ("resolved_by_id");
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interests" ADD CONSTRAINT "interests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interests" ADD CONSTRAINT "interests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "past_usernames" ADD CONSTRAINT "past_usernames_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_roles" ADD CONSTRAINT "profile_roles_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profile_roles" ADD CONSTRAINT "profile_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "profile_roles" ADD CONSTRAINT "profile_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_skill_uses" ADD CONSTRAINT "profile_skill_uses_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_skill_uses" ADD CONSTRAINT "profile_skill_uses_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "profile_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_skill_uses" ADD CONSTRAINT "profile_skill_uses_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "profile_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_certificate_id_fkey" FOREIGN KEY ("certificate_id") REFERENCES "certificates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "profile_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- A name someone let go stays theirs, whichever write changed it or closed the account. It runs after
-- the row's own unique key was settled, so it also sees a name given up a moment before.
CREATE FUNCTION keep_past_username() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' AND NEW.username IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM past_usernames past
      WHERE past.username = NEW.username AND past.user_id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'This username was someone else''s'
        USING ERRCODE = 'unique_violation', TABLE = 'past_usernames', CONSTRAINT = 'past_usernames_pkey';
    END IF;

    DELETE FROM past_usernames WHERE username = NEW.username;
  END IF;

  IF TG_OP <> 'INSERT' AND OLD.username IS NOT NULL
    AND (TG_OP = 'DELETE' OR NEW.username IS DISTINCT FROM OLD.username) THEN
    INSERT INTO past_usernames (username, user_id)
    VALUES (OLD.username, CASE WHEN TG_OP = 'UPDATE' THEN NEW.id END)
    ON CONFLICT (username) DO UPDATE SET user_id = EXCLUDED.user_id;
  END IF;

  RETURN NULL;
END;
$$;
CREATE TRIGGER keep_past_username AFTER INSERT OR DELETE OR UPDATE OF username ON users
FOR EACH ROW EXECUTE FUNCTION keep_past_username();
