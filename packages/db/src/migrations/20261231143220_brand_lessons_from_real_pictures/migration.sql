CREATE TYPE "DraftAskKind" AS ENUM('recording', 'page', 'language');
CREATE TYPE "DraftAskProblem" AS ENUM('no_steps', 'no_pictures', 'unreadable', 'broke');
CREATE TYPE "DraftAskState" AS ENUM('reading', 'cutting', 'ready', 'failed');
ALTER TYPE "FollowUpKind" ADD VALUE 'draft_company_lesson';
CREATE TABLE "brand_attachments" (
	"batch_id" uuid,
	"clip_digest" text,
	"clip_url" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"digest" text NOT NULL,
	"duration_ms" integer,
	"expires_at" timestamp(3),
	"height" integer NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"uploaded_by_id" uuid,
	"url" text NOT NULL,
	"width" integer NOT NULL
);
CREATE TABLE "brand_draft_asks" (
	"asked_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"draft_id" uuid,
	"frames_url" text,
	"id" uuid PRIMARY KEY,
	"input" jsonb NOT NULL,
	"is_free" boolean DEFAULT false NOT NULL,
	"kind" "DraftAskKind" NOT NULL,
	"organization_id" uuid NOT NULL,
	"problem" "DraftAskProblem",
	"state" "DraftAskState" DEFAULT 'reading'::"DraftAskState" NOT NULL,
	"steps" jsonb,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE TABLE "brand_finishes" (
	"billed" boolean DEFAULT false NOT NULL,
	"finished_at" timestamp(3) NOT NULL,
	"lesson_id" uuid,
	"lesson_title" text NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid,
	CONSTRAINT "brand_finishes_pkey" PRIMARY KEY("user_id","lesson_id")
);
CREATE TABLE "brand_lesson_days" (
	"day" date,
	"finished" integer DEFAULT 0 NOT NULL,
	"lesson_id" uuid,
	"opened" integer DEFAULT 0 NOT NULL,
	"went_on" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "brand_lesson_days_pkey" PRIMARY KEY("lesson_id","day")
);
CREATE TABLE "brand_lesson_drafts" (
	"draft" jsonb NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid,
	"live" jsonb,
	"organization_id" uuid NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE TABLE "brand_screen_days" (
	"day" date,
	"lesson_id" uuid,
	"reached" integer DEFAULT 0 NOT NULL,
	"screen_id" uuid,
	CONSTRAINT "brand_screen_days_pkey" PRIMARY KEY("lesson_id","screen_id","day")
);
ALTER TABLE "academy_courses" DROP CONSTRAINT "academy_courses_asked_id_fkey";
ALTER TABLE "onboarding_drafts" DROP CONSTRAINT "onboarding_drafts_brand_hold_id_fkey";
DROP INDEX "academy_courses_asked_id_idx";
ALTER TABLE "academy_courses" ADD COLUMN "icon_id" uuid;
ALTER TABLE "brand_people" ADD COLUMN "lesson_opened_at" timestamp(3);
ALTER TABLE "brand_people" ADD COLUMN "open_lesson_id" uuid;
ALTER TABLE "brand_problems" ADD COLUMN "ask_count" integer DEFAULT 0 NOT NULL;
ALTER TABLE "brand_problems" ADD COLUMN "from_visitor" boolean DEFAULT false NOT NULL;
ALTER TABLE "media_assets" ADD COLUMN "clip_url" text;
ALTER TABLE "academy_courses" ALTER COLUMN "line" DROP NOT NULL;
ALTER TABLE "academy_courses" ALTER COLUMN "plan" DROP NOT NULL;
ALTER TABLE "brand_pages" ALTER COLUMN "example" DROP NOT NULL;
ALTER TABLE "brand_problems" ALTER COLUMN "answerable" DROP NOT NULL;
CREATE INDEX "brand_attachments_batch_id_idx" ON "brand_attachments" ("batch_id");
CREATE INDEX "brand_attachments_expires_at_idx" ON "brand_attachments" ("expires_at");
CREATE INDEX "brand_attachments_organization_id_created_at_idx" ON "brand_attachments" ("organization_id","created_at");
CREATE INDEX "brand_attachments_uploaded_by_id_idx" ON "brand_attachments" ("uploaded_by_id");
CREATE INDEX "brand_draft_asks_asked_by_id_idx" ON "brand_draft_asks" ("asked_by_id");
CREATE INDEX "brand_draft_asks_draft_id_idx" ON "brand_draft_asks" ("draft_id");
CREATE INDEX "brand_draft_asks_organization_id_created_at_idx" ON "brand_draft_asks" ("organization_id","created_at");
CREATE INDEX "brand_draft_asks_state_updated_at_idx" ON "brand_draft_asks" ("state","updated_at");
CREATE INDEX "brand_finishes_organization_id_finished_at_idx" ON "brand_finishes" ("organization_id","finished_at");
CREATE INDEX "brand_lesson_drafts_lesson_id_idx" ON "brand_lesson_drafts" ("lesson_id");
CREATE UNIQUE INDEX "brand_lesson_drafts_organization_id_lesson_id_key" ON "brand_lesson_drafts" ("organization_id","lesson_id");
CREATE INDEX "academy_courses_icon_id_idx" ON "academy_courses" ("icon_id") WHERE (icon_id IS NOT NULL);
ALTER TABLE "brand_attachments" ADD CONSTRAINT "brand_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_attachments" ADD CONSTRAINT "brand_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_asked_by_id_fkey" FOREIGN KEY ("asked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "brand_lesson_drafts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_finishes" ADD CONSTRAINT "brand_finishes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_finishes" ADD CONSTRAINT "brand_finishes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lesson_days" ADD CONSTRAINT "brand_lesson_days_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lesson_drafts" ADD CONSTRAINT "brand_lesson_drafts_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lesson_drafts" ADD CONSTRAINT "brand_lesson_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_screen_days" ADD CONSTRAINT "brand_screen_days_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "academy_courses" ADD CONSTRAINT "academy_courses_icon_id_fkey" FOREIGN KEY ("icon_id") REFERENCES "lesson_icons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- People who brought a problem count beside whoever asks it now, the company's own team left out.
UPDATE brand_problems problem SET ask_count = asked.people
FROM (
  SELECT brand_problem_id, count(DISTINCT user_id)::int AS people
  FROM (
    SELECT brand_problem_id, organization_id, user_id FROM goals WHERE brand_problem_id IS NOT NULL
    UNION
    SELECT brand_problem_id, organization_id, user_id FROM onboarding_drafts WHERE brand_problem_id IS NOT NULL
  ) brought
  WHERE NOT EXISTS (
    SELECT 1 FROM members teammate
    WHERE teammate.organization_id = brought.organization_id AND teammate.user_id = brought.user_id
  )
  GROUP BY brand_problem_id
) asked
WHERE asked.brand_problem_id = problem.id;

-- Every course on a company's page was written from its website before anyone asked. People who
-- started one keep it, and what customers asked waits for a lesson again.
UPDATE "courses" course SET "archived_at" = now()
FROM "academy_courses" placed
WHERE placed."course_id" = course."id" AND course."archived_at" IS NULL;

UPDATE "brand_problems" problem SET "course_id" = NULL
FROM "academy_courses" placed
WHERE placed."course_id" = problem."course_id";

-- Topics were named to group those courses. One another course is on stays, and one its team changed.
DELETE FROM "brand_topics" topic
WHERE NOT EXISTS (
  SELECT 1 FROM "courses" course
  WHERE course."brand_topic_id" = topic."id" AND course."archived_at" IS NULL
) AND NOT EXISTS (
  SELECT 1 FROM "content_fixes" fix, jsonb_array_elements(fix."changes") change
  WHERE fix."organization_id" = topic."organization_id"
    AND change->>'model' = 'BrandTopic' AND change->>'id' = topic."id"::text
);

DELETE FROM "follow_ups" WHERE "kind" = 'write_academy';

-- A company that took its page and never pressed to have its courses written has a page now.
INSERT INTO "brand_pages" ("organization_id", "language", "line", "example")
SELECT site."organization_id", COALESCE(site."languages"[1], 'en'), company."description", ''
FROM "brand_sites" site JOIN "organizations" company ON company."id" = site."organization_id"
WHERE site."state" = 'found' AND site."claimed_at" IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO "product_words" ("product_id", "language", "line")
SELECT product."id", COALESCE(site."languages"[1], 'en'), product."description"
FROM "brand_sites" site JOIN "products" product ON product."organization_id" = site."organization_id"
WHERE site."state" = 'found' AND site."claimed_at" IS NOT NULL
  AND product."archived_at" IS NULL AND product."description" <> ''
ON CONFLICT DO NOTHING;

UPDATE "brand_sites" SET "state" = 'draft' WHERE "state" = 'found' AND "claimed_at" IS NOT NULL;

-- Changes to what people do with a product, to its longer text and to which courses teach a job's
-- requirement, which nothing has anymore.
UPDATE "content_fixes" fix SET "changes" = kept."changes"
FROM (
  SELECT old."id", COALESCE(
    jsonb_agg(
      CASE WHEN change->>'model' = 'ProductWord' THEN jsonb_set(change, '{fields}', (
        SELECT jsonb_agg(field || jsonb_build_object(
          'after', CASE WHEN jsonb_typeof(field->'after') = 'object' THEN (field->'after') - 'about' ELSE field->'after' END,
          'before', CASE WHEN jsonb_typeof(field->'before') = 'object' THEN (field->'before') - 'about' ELSE field->'before' END
        ) ORDER BY field_place)
        FROM jsonb_array_elements(change->'fields') WITH ORDINALITY AS said (field, field_place)
      ))
      WHEN change->>'model' = 'Product' AND jsonb_typeof(change->'row'->'words') = 'object'
        AND change->'row'->'words' <> '{}'
      THEN jsonb_set(change, '{row,words}', (
        SELECT jsonb_object_agg(language, words - 'about')
        FROM jsonb_each(change->'row'->'words') AS said (language, words)
      )) ELSE change END
      ORDER BY place
    ) FILTER (WHERE change->>'model' NOT IN ('OpeningLine', 'ProductUse') AND change->>'op' <> 'setUses'),
    '[]'
  ) AS "changes"
  FROM "content_fixes" old,
    jsonb_array_elements(old."changes") WITH ORDINALITY AS listed (change, place)
  WHERE old."changes" @> '[{"model": "OpeningLine"}]' OR old."changes" @> '[{"model": "ProductUse"}]'
    OR old."changes" @> '[{"op": "setUses"}]'
    OR old."changes" @> '[{"model": "ProductWord"}]'
    OR old."changes" @> '[{"model": "Product", "op": "create"}]'
  GROUP BY old."id"
) kept
WHERE fix."id" = kept."id";

DELETE FROM "content_fixes" WHERE "changes" = '[]';
