CREATE TYPE "InterestVerb" AS ENUM('read', 'watch', 'listen', 'play', 'do', 'use');
CREATE TYPE "OpeningEmployment" AS ENUM('fullTime', 'partTime', 'contract', 'internship', 'temporary');
CREATE TYPE "OpeningPayPeriod" AS ENUM('hour', 'month', 'year');
CREATE TYPE "OpeningSection" AS ENUM('about', 'does', 'asks', 'plus', 'offers', 'steps', 'company');
CREATE TYPE "OpeningWorkMode" AS ENUM('onSite', 'hybrid', 'remote');
CREATE TYPE "ProfileRoleKind" AS ENUM('work', 'school');
CREATE TYPE "ReportOutcome" AS ENUM('removed', 'kept');
CREATE TYPE "ReportReason" AS ENUM('impersonation', 'offensive', 'spam', 'other');
ALTER TYPE "FollowUpKind" ADD VALUE 'expire_person_page' BEFORE 'make_chapter_mind_map';
ALTER TYPE "FollowUpKind" ADD VALUE 'find_role_brands' BEFORE 'make_chapter_mind_map';
CREATE TABLE "brand_topic_words" (
	"language" varchar(10),
	"name" text NOT NULL,
	"topic_id" uuid,
	CONSTRAINT "brand_topic_words_pkey" PRIMARY KEY("topic_id","language")
);

CREATE TABLE "brand_topics" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);

CREATE TABLE "opening_line_skills" (
	"line_id" uuid,
	"skill_id" uuid,
	CONSTRAINT "opening_line_skills_pkey" PRIMARY KEY("line_id","skill_id")
);

CREATE TABLE "opening_line_words" (
	"language" varchar(10),
	"line_id" uuid,
	"text" text NOT NULL,
	CONSTRAINT "opening_line_words_pkey" PRIMARY KEY("line_id","language")
);

CREATE TABLE "opening_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"opening_id" uuid NOT NULL,
	"position" smallint,
	"section" "OpeningSection" NOT NULL
);

CREATE TABLE "opening_products" (
	"opening_id" uuid,
	"product_id" uuid,
	CONSTRAINT "opening_products_pkey" PRIMARY KEY("opening_id","product_id")
);

CREATE TABLE "follows" (
	"followed_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid,
	"person_id" uuid,
	"product_id" uuid,
	"seen_at" timestamp(3),
	"user_id" uuid NOT NULL,
	"handover_id" uuid,
	CONSTRAINT "follows_user_id_target_key" UNIQUE NULLS NOT DISTINCT("user_id","organization_id","product_id","person_id","handover_id"),
	CONSTRAINT "follows_one_target" CHECK ((num_nonnulls(organization_id, product_id, person_id) = 1))
);

CREATE TABLE "product_use_words" (
	"language" varchar(10),
	"line" text,
	"title" text NOT NULL,
	"use_id" uuid,
	CONSTRAINT "product_use_words_pkey" PRIMARY KEY("use_id","language")
);

CREATE TABLE "posting_work" (
	"done_at" timestamp(3),
	"failures" smallint DEFAULT 0 NOT NULL,
	"id" text PRIMARY KEY,
	"organization_id" uuid NOT NULL,
	"revision" text NOT NULL
);

CREATE TABLE "product_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"position" smallint NOT NULL,
	"product_id" uuid NOT NULL,
	"topic_id" uuid
);

CREATE TABLE "product_words" (
	"about" text,
	"edited_at" timestamp(3),
	"language" varchar(10),
	"line" text NOT NULL,
	"product_id" uuid,
	CONSTRAINT "product_words_pkey" PRIMARY KEY("product_id","language")
);

CREATE TABLE "blocks" (
	"blocked_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid,
	CONSTRAINT "blocks_pkey" PRIMARY KEY("user_id","blocked_id")
);

CREATE TABLE "brand_lookups" (
	"finished_at" timestamp(3),
	"key" text PRIMARY KEY,
	"organization_id" uuid,
	"run_id" text NOT NULL,
	"started_at" timestamp(3) DEFAULT now() NOT NULL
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

CREATE TABLE "page_checks" (
	"about" text[] NOT NULL,
	"check_id" uuid NOT NULL,
	"key" text,
	"refused" boolean[],
	"started_at" timestamp(3) NOT NULL,
	"subject" text NOT NULL,
	"user_id" uuid,
	CONSTRAINT "page_checks_pkey" PRIMARY KEY("user_id","key")
);

CREATE TABLE "page_removals" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"owed_at" timestamp(3) DEFAULT now() NOT NULL,
	"pictures" text[] NOT NULL,
	"tags" text[] NOT NULL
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
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"lookup_key" text,
	"refused_organization_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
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
	"brand_lookup_day" date,
	"brand_lookups" smallint DEFAULT 0 NOT NULL,
	"shows_place" boolean DEFAULT true NOT NULL,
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
	"user_id" uuid NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL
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

CREATE TABLE "site_domains" (
	"challenge" text NOT NULL,
	"checked_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"failing_since" timestamp(3),
	"hostname" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid,
	"proved_at" timestamp(3),
	"remove_owed_at" timestamp(3),
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid,
	"verified_at" timestamp(3),
	CONSTRAINT "site_domains_owner_check" CHECK (((num_nonnulls(organization_id, user_id) = 1) OR ((num_nonnulls(organization_id, user_id) = 0) AND (remove_owed_at IS NOT NULL))))
);

CREATE TABLE "skill_tests" (
	"asked" smallint NOT NULL,
	"conversation_id" uuid,
	"course_id" uuid,
	"course_level" "CourseLevel",
	"due_at" timestamp(3) NOT NULL,
	"finished_at" timestamp(3),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"key" text NOT NULL,
	"kind" "CertificateKind" NOT NULL,
	"language" varchar(10) NOT NULL,
	"level" varchar(2),
	"minutes" smallint NOT NULL,
	"passed" boolean,
	"profile_skill_id" uuid,
	"questions" jsonb NOT NULL,
	"right" smallint,
	"started_at" timestamp(3) NOT NULL,
	"target_language" varchar(10),
	"user_id" uuid NOT NULL,
	"heard" jsonb DEFAULT '{}' NOT NULL,
	"paused_at" timestamp(3)
);

ALTER TABLE "academy_courses" DROP CONSTRAINT "academy_courses_shelf_id_fkey";
DROP INDEX "academy_courses_shelf_id_position_idx";
ALTER TABLE "organizations" ADD COLUMN "links" text[];
ALTER TABLE "organizations" ADD COLUMN "topic_attempts" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "organizations" ADD COLUMN "topics_owed_at" timestamp(3) DEFAULT now();
ALTER TABLE "organizations" ADD COLUMN "logo_color" varchar(7);
ALTER TABLE "academy_courses" ADD COLUMN "picture_attempts" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "brand_openings" ADD COLUMN "closes_on" date;
ALTER TABLE "brand_openings" ADD COLUMN "employment" "OpeningEmployment";
ALTER TABLE "brand_openings" ADD COLUMN "language" varchar(10);
ALTER TABLE "brand_openings" ADD COLUMN "lines_source_hash" text;
ALTER TABLE "brand_openings" ADD COLUMN "pay" text;
ALTER TABLE "brand_openings" ADD COLUMN "pay_currency" varchar(3);
ALTER TABLE "brand_openings" ADD COLUMN "pay_max" numeric(14,2);
ALTER TABLE "brand_openings" ADD COLUMN "pay_min" numeric(14,2);
ALTER TABLE "brand_openings" ADD COLUMN "pay_period" "OpeningPayPeriod";
ALTER TABLE "brand_openings" ADD COLUMN "posted_on" date;
ALTER TABLE "brand_openings" ADD COLUMN "work_mode" "OpeningWorkMode";
ALTER TABLE "certificates" ADD COLUMN "completed_at" timestamp(3);
ALTER TABLE "certificates" ADD COLUMN "tested_at" timestamp(3);
ALTER TABLE "courses" ADD COLUMN "brand_topic_id" uuid CONSTRAINT "courses_brand_topic_id_fkey" REFERENCES "brand_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "products" ADD COLUMN "position" smallint;
ALTER TABLE "products" ADD COLUMN "word_attempts" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "products" ADD COLUMN "words_owed_at" timestamp(3) DEFAULT now();
ALTER TABLE "item_sets" ADD COLUMN "held_for" text;
ALTER TABLE "items" ADD COLUMN "held_for" text;
ALTER TABLE "certificates" ALTER COLUMN "completed_on" DROP NOT NULL;
CREATE INDEX "brand_topics_organization_id_position_idx" ON "brand_topics" ("organization_id","position");
CREATE INDEX "opening_line_skills_skill_id_idx" ON "opening_line_skills" ("skill_id");
CREATE UNIQUE INDEX "opening_lines_opening_id_section_position_key" ON "opening_lines" ("opening_id","section","position");
CREATE INDEX "opening_products_product_id_idx" ON "opening_products" ("product_id");
CREATE INDEX "posting_work_organization_id_idx" ON "posting_work" ("organization_id");
CREATE INDEX "courses_brand_topic_id_idx" ON "courses" ("brand_topic_id");
CREATE INDEX "follows_handover_id_idx" ON "follows" ("handover_id");
CREATE INDEX "follows_organization_id_idx" ON "follows" ("organization_id");
CREATE INDEX "follows_person_id_idx" ON "follows" ("person_id");
CREATE INDEX "follows_product_id_idx" ON "follows" ("product_id");
CREATE INDEX "product_uses_product_id_position_idx" ON "product_uses" ("product_id","position");
CREATE INDEX "product_uses_topic_id_idx" ON "product_uses" ("topic_id");
CREATE INDEX "blocks_blocked_id_idx" ON "blocks" ("blocked_id");
CREATE INDEX "brand_lookups_organization_id_idx" ON "brand_lookups" ("organization_id");
CREATE INDEX "interests_product_id_idx" ON "interests" ("product_id");
CREATE INDEX "interests_user_id_position_idx" ON "interests" ("user_id","position");
CREATE INDEX "past_usernames_user_id_idx" ON "past_usernames" ("user_id");
CREATE UNIQUE INDEX "profile_links_user_id_url_key" ON "profile_links" ("user_id","url");
CREATE INDEX "profile_roles_confirmed_by_id_idx" ON "profile_roles" ("confirmed_by_id");
CREATE INDEX "profile_roles_lookup_key_idx" ON "profile_roles" ("lookup_key") WHERE lookup_key IS NOT NULL;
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
CREATE UNIQUE INDEX "site_domains_organization_id_key" ON "site_domains" ("organization_id");
CREATE UNIQUE INDEX "site_domains_user_id_key" ON "site_domains" ("user_id");
CREATE UNIQUE INDEX "site_domains_proved_hostname_key" ON "site_domains" ("hostname") WHERE (proved_at IS NOT NULL);
CREATE UNIQUE INDEX "site_domains_verified_hostname_key" ON "site_domains" ("hostname") WHERE (verified_at IS NOT NULL);
CREATE UNIQUE INDEX "skill_tests_open_key" ON "skill_tests" ("user_id","kind","key") WHERE finished_at IS NULL;
CREATE UNIQUE INDEX "skill_tests_conversation_id_key" ON "skill_tests" ("conversation_id");
CREATE INDEX "skill_tests_history_idx" ON "skill_tests" ("user_id","kind","key","started_at");
ALTER TABLE "brand_topic_words" ADD CONSTRAINT "brand_topic_words_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "brand_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_topics" ADD CONSTRAINT "brand_topics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_line_skills" ADD CONSTRAINT "opening_line_skills_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "opening_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_line_skills" ADD CONSTRAINT "opening_line_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_line_words" ADD CONSTRAINT "opening_line_words_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "opening_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_lines" ADD CONSTRAINT "opening_lines_opening_id_fkey" FOREIGN KEY ("opening_id") REFERENCES "brand_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_products" ADD CONSTRAINT "opening_products_opening_id_fkey" FOREIGN KEY ("opening_id") REFERENCES "brand_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_products" ADD CONSTRAINT "opening_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "posting_work" ADD CONSTRAINT "posting_work_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_use_words" ADD CONSTRAINT "product_use_words_use_id_fkey" FOREIGN KEY ("use_id") REFERENCES "product_uses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_uses" ADD CONSTRAINT "product_uses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_uses" ADD CONSTRAINT "product_uses_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "brand_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_words" ADD CONSTRAINT "product_words_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lookups" ADD CONSTRAINT "brand_lookups_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interests" ADD CONSTRAINT "interests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interests" ADD CONSTRAINT "interests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "page_checks" ADD CONSTRAINT "page_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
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
ALTER TABLE "site_domains" ADD CONSTRAINT "site_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "site_domains" ADD CONSTRAINT "site_domains_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "skill_tests" ADD CONSTRAINT "skill_tests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "skill_tests" ADD CONSTRAINT "skill_tests_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "language_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Keep the shelf id so edits to its name can still be undone.
INSERT INTO brand_topics (id, organization_id, position, created_at, updated_at)
SELECT shelf.id, shelf.organization_id,
  row_number() OVER (PARTITION BY shelf.organization_id ORDER BY shelf.position, shelf.id) - 1,
  shelf.created_at, shelf.updated_at
FROM academy_shelves shelf
WHERE EXISTS (SELECT 1 FROM academy_shelf_titles title WHERE title.shelf_id = shelf.id)
  AND EXISTS (SELECT 1 FROM academy_courses place WHERE place.shelf_id = shelf.id AND place.kind = 'idea');

INSERT INTO brand_topic_words (topic_id, language, name)
SELECT topic.id, title.language, title.title
FROM academy_shelf_titles title JOIN brand_topics topic ON topic.id = title.shelf_id;

UPDATE courses course SET brand_topic_id = topic.id
FROM academy_courses place JOIN brand_topics topic ON topic.id = place.shelf_id
WHERE place.course_id = course.id AND place.kind = 'idea' AND place.original_id IS NULL;

-- A place was one of its shelf's. It's now one of the page's ideas, or of its product's how-to courses.
UPDATE academy_courses place SET position = ranked.position
FROM (
  SELECT listed.course_id,
    row_number() OVER (
      PARTITION BY shelf.organization_id, listed.kind,
        CASE WHEN listed.kind = 'howTo' THEN listed.product_id END
      ORDER BY shelf.position, shelf.id, listed.position, listed.course_id
    ) - 1 AS position
  FROM academy_courses listed JOIN academy_shelves shelf ON shelf.id = listed.shelf_id
  WHERE listed.original_id IS NULL AND listed.position IS NOT NULL
) ranked
WHERE ranked.course_id = place.course_id AND ranked.position <> place.position;

INSERT INTO product_words (product_id, language, line, edited_at)
SELECT DISTINCT ON (product.id, page.language)
  product.id, page.language, said.entry ->> 'line', page.edited_at
FROM brand_pages page
CROSS JOIN LATERAL jsonb_array_elements(page.product_lines) WITH ORDINALITY said (entry, place)
JOIN products product
  ON product.id::text = said.entry ->> 'productId' AND product.organization_id = page.organization_id
WHERE said.entry ->> 'line' <> ''
ORDER BY product.id, page.language, said.place;

UPDATE products product SET position = listed.place - 1
FROM (
  SELECT DISTINCT ON (page.organization_id, said.entry ->> 'productId')
    page.organization_id, said.entry ->> 'productId' AS product_id, said.place
  FROM brand_pages page
  JOIN brand_sites site
    ON site.organization_id = page.organization_id AND site.languages[1] = page.language
  CROSS JOIN LATERAL jsonb_array_elements(page.product_lines) WITH ORDINALITY said (entry, place)
  ORDER BY page.organization_id, said.entry ->> 'productId', said.place
) listed
WHERE product.id::text = listed.product_id AND product.organization_id = listed.organization_id;

INSERT INTO follows (user_id, organization_id, followed_at, seen_at)
SELECT user_id, organization_id, followed_at, news_seen_at
FROM brand_people WHERE followed_at IS NOT NULL;

INSERT INTO follows (user_id, organization_id, handover_id, followed_at, seen_at)
SELECT kept.user_id, handover.organization_id, handover.id, kept.followed_at, kept.news_seen_at
FROM brand_handover_agreements kept JOIN brand_handovers handover ON handover.id = kept.handover_id
WHERE kept.followed_at IS NOT NULL;

-- Only an open job's posting is read again, so any other keeps the requirements it showed, line by line.
WITH kept AS MATERIALIZED (
  SELECT uuidv7() AS line_id, opening.id AS opening_id, opening.asks, own.language, said.place
  FROM brand_openings opening
  LEFT JOIN sources source ON source.id = opening.source_id
  LEFT JOIN brand_sites site ON site.organization_id = opening.organization_id
  CROSS JOIN LATERAL (
    SELECT entry.key AS language, entry.value AS texts
    FROM jsonb_each(CASE jsonb_typeof(opening.asks) WHEN 'object' THEN opening.asks ELSE '{}' END) entry
    WHERE entry.value <> '[]'
    ORDER BY entry.key IS NOT DISTINCT FROM source.language DESC,
      entry.key IS NOT DISTINCT FROM site.languages[1] DESC, entry.key
    LIMIT 1
  ) own
  CROSS JOIN LATERAL jsonb_array_elements_text(own.texts) WITH ORDINALITY said (text, place)
  WHERE opening.status <> 'open' OR opening.source_id IS NULL OR opening.posting_url IS NULL
), written_in AS (
  UPDATE brand_openings opening SET language = kept.language
  FROM kept WHERE kept.opening_id = opening.id
), lines AS (
  INSERT INTO opening_lines (id, opening_id, section, position)
  SELECT line_id, opening_id, 'asks', place - 1 FROM kept
)
INSERT INTO opening_line_words (line_id, language, text)
SELECT kept.line_id, entry.key, said.text
FROM kept
CROSS JOIN LATERAL jsonb_each(kept.asks) entry
CROSS JOIN LATERAL jsonb_array_elements_text(entry.value) WITH ORDINALITY said (text, place)
WHERE said.place = kept.place;

-- The page's history says the same in the new shapes, so an old change can still be read and undone.
UPDATE content_fixes fix SET changes = moved.changes
FROM (
  SELECT stored.id, jsonb_agg(part.change ORDER BY listed.place, part.rank, part.change ->> 'id') AS changes
  FROM content_fixes stored
  CROSS JOIN LATERAL jsonb_array_elements(stored.changes) WITH ORDINALITY listed (change, place)
  LEFT JOIN brand_pages page
    ON listed.change ->> 'model' = 'BrandPage' AND page.id::text = listed.change ->> 'id'
  CROSS JOIN LATERAL (
    SELECT field IS NOT NULL AS found, field -> 'before' AS before, field -> 'after' AS after
    FROM (SELECT 1) one
    LEFT JOIN LATERAL jsonb_array_elements(
      CASE WHEN listed.change ->> 'model' = 'BrandPage' THEN listed.change -> 'fields' ELSE '[]' END
    ) field ON field ->> 'field' = 'productLines'
  ) lines
  CROSS JOIN LATERAL (
    -- What isn't about products, under its new name.
    SELECT 0 AS rank, CASE
      WHEN listed.change ->> 'model' = 'AcademyShelf' AND listed.change ->> 'op' = 'setCourses'
        THEN listed.change || jsonb_build_object('model', 'BrandPage', 'id', stored.unit_id)
      WHEN listed.change ->> 'model' = 'AcademyShelf'
        THEN listed.change || jsonb_build_object('model', 'BrandTopic')
      WHEN lines.found THEN jsonb_set(listed.change, '{fields}', (
        SELECT COALESCE(jsonb_agg(field), '[]') FROM jsonb_array_elements(listed.change -> 'fields') field
        WHERE field ->> 'field' <> 'productLines'
      ))
      ELSE listed.change
    END AS change
    UNION ALL
    SELECT 1, jsonb_build_object(
      'model', 'ProductWord', 'op', 'set', 'id', product.id, 'roots', '{}'::jsonb,
      'fields', jsonb_build_array(jsonb_build_object(
        'field', page.language,
        'before', CASE WHEN product.was IS NOT NULL
          THEN jsonb_build_object('about', NULL, 'line', product.was) END,
        'after', CASE WHEN product.said IS NOT NULL
          THEN jsonb_build_object('about', NULL, 'line', product.said) END
      ))
    )
    FROM (
      SELECT COALESCE(was.entry ->> 'productId', said.entry ->> 'productId') AS id,
        was.entry ->> 'line' AS was, said.entry ->> 'line' AS said
      FROM jsonb_array_elements(CASE WHEN lines.found THEN lines.before ELSE '[]' END) was (entry)
      FULL JOIN jsonb_array_elements(CASE WHEN lines.found THEN lines.after ELSE '[]' END) said (entry)
        ON was.entry ->> 'productId' = said.entry ->> 'productId'
    ) product
    WHERE page.id IS NOT NULL AND product.was IS DISTINCT FROM product.said
    UNION ALL
    SELECT 2, jsonb_build_object(
      'model', 'BrandPage', 'op', 'setProducts', 'id', page.id, 'roots', '{}'::jsonb,
      'fields', jsonb_build_array(jsonb_build_object(
        'field', 'setProducts', 'before', kept.before, 'after', kept.after
      ))
    )
    FROM (
      SELECT jsonb_agg(was.entry -> 'productId' ORDER BY was.place) AS before,
        jsonb_agg(was.entry -> 'productId' ORDER BY said.place) AS after
      FROM jsonb_array_elements(CASE WHEN lines.found THEN lines.before ELSE '[]' END)
        WITH ORDINALITY was (entry, place)
      JOIN jsonb_array_elements(CASE WHEN lines.found THEN lines.after ELSE '[]' END)
        WITH ORDINALITY said (entry, place)
        ON was.entry ->> 'productId' = said.entry ->> 'productId'
    ) kept
    WHERE page.id IS NOT NULL AND kept.before <> kept.after
  ) part
  WHERE EXISTS (
    SELECT 1 FROM jsonb_array_elements(stored.changes) named (change)
    WHERE named.change ->> 'model' = 'AcademyShelf' OR (
      named.change ->> 'model' = 'BrandPage'
      AND named.change -> 'fields' @> '[{"field": "productLines"}]'
    )
  )
  -- A change of nothing but the products' lines is only told by them.
  AND part.change -> 'fields' IS DISTINCT FROM '[]'::jsonb
  GROUP BY stored.id
) moved
WHERE moved.id = fix.id;

-- The ids stay: a sign-in on a company's own domain names the row it was made through.
INSERT INTO "site_domains" ("id", "organization_id", "hostname", "challenge", "checked_at", "created_at", "failing_since", "proved_at", "remove_owed_at", "updated_at", "verified_at")
SELECT "id", "organization_id", "hostname", "challenge", "checked_at", "created_at", "failing_since", "proved_at", "remove_owed_at", "updated_at", "verified_at" FROM "brand_domains";

UPDATE certificates SET completed_at = created_at;
UPDATE items SET held_for = 'mock' WHERE mock_only;
UPDATE item_sets SET held_for = 'mock' WHERE mock_only;

CREATE FUNCTION keep_mock_reserve() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.mock_only AND NEW.held_for IS NULL THEN NEW.held_for = 'mock'; END IF;
  NEW.mock_only = NEW.held_for IS NOT NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER keep_mock_reserve BEFORE INSERT ON items FOR EACH ROW EXECUTE FUNCTION keep_mock_reserve();
CREATE TRIGGER keep_mock_reserve BEFORE INSERT ON item_sets FOR EACH ROW EXECUTE FUNCTION keep_mock_reserve();

-- An account keeps the last three names it left, so old links and printed codes still open its page.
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

  IF OLD.username IS NOT NULL
    AND (TG_OP = 'DELETE' OR NEW.username IS DISTINCT FROM OLD.username)
    AND EXISTS (
      SELECT 1 FROM profiles page
      WHERE page.user_id = OLD.id
        AND (page.published_at IS NOT NULL OR page.adult_on <= (now() AT TIME ZONE 'UTC')::date)
    )
  THEN
    INSERT INTO past_usernames (username, user_id) VALUES (OLD.username, OLD.id)
    ON CONFLICT (username) DO UPDATE SET created_at = EXCLUDED.created_at, user_id = EXCLUDED.user_id;

    DELETE FROM past_usernames WHERE username IN (
      SELECT left_name.username FROM past_usernames left_name
      WHERE left_name.user_id = OLD.id
      ORDER BY left_name.created_at DESC, left_name.username
      OFFSET 3
    );
  END IF;

  RETURN OLD;
END;
$$;
-- After the unique key settles, so a name released by a concurrent write is already reserved.
CREATE TRIGGER keep_past_username AFTER INSERT OR UPDATE OF username ON users
FOR EACH ROW EXECUTE FUNCTION keep_past_username();
-- Before the account's profile goes with it, which says whether anybody could have met the name.
CREATE TRIGGER keep_closed_username BEFORE DELETE ON users
FOR EACH ROW EXECUTE FUNCTION keep_past_username();
