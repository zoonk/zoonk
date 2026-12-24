-- An exam plan on Spanish found the language's own course by its title, so "Espanhol" holds only
-- that exam's prep and the next person learning Spanish would study it. Its row becomes the exam's
-- course, so the plans, chapters, lessons and progress on it stay as they are, and the language gets
-- a course of its own back at the same address, still without chapters, for its first learner's plan
-- to outline. It isn't split when someone learning the language already has a plan in it.
DO $$
DECLARE
  "exam" "courses"%ROWTYPE;
  "language_course" UUID;
BEGIN
  SELECT * INTO "exam" FROM "courses"
  WHERE "id" = '019ec6c6-5d1c-7735-b63d-9bc964d19d49'
    AND "format" = 'language'
    AND EXISTS (SELECT 1 FROM "course_chapters" WHERE "course_id" = '019ec6c6-5d1c-7735-b63d-9bc964d19d49')
    AND NOT EXISTS (
      SELECT 1 FROM "goals"
      WHERE "primary_course_id" = '019ec6c6-5d1c-7735-b63d-9bc964d19d49' AND "kind" = 'language'
    );

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE "courses"
  SET "format" = 'core', "family_id" = NULL, "slug" = "exam"."slug" || '-siele'
  WHERE "id" = "exam"."id";

  INSERT INTO "courses" (
    "family_id", "organization_id", "format", "is_published", "language", "slug", "title",
    "normalized_title", "description", "landing_page", "target_language", "image_url", "visibility",
    "created_at", "updated_at"
  )
  VALUES (
    "exam"."family_id", "exam"."organization_id", 'language', "exam"."is_published",
    "exam"."language", "exam"."slug", "exam"."title", "exam"."normalized_title",
    "exam"."description", "exam"."landing_page", "exam"."target_language", "exam"."image_url",
    "exam"."visibility", "exam"."created_at", now()
  )
  RETURNING "id" INTO "language_course";

  INSERT INTO "course_categories" ("course_id", "category") VALUES ("language_course", 'languages');

  UPDATE "courses" SET "listed_as_id" = "language_course" WHERE "listed_as_id" = "exam"."id";
END $$;

-- The catalog lists one course per language, its own: any other on it is listed as that one.
UPDATE "courses" AS "course"
SET "listed_as_id" = "listed"."id"
FROM "courses" AS "listed", "organizations" AS "organization"
WHERE "organization"."slug" = 'ai'
  AND "course"."organization_id" = "organization"."id"
  AND "listed"."organization_id" = "organization"."id"
  AND "course"."listed_as_id" IS NULL
  AND "course"."visibility" = 'public'
  AND "course"."format" NOT IN ('language', 'exam')
  AND "listed"."visibility" = 'public'
  AND "listed"."format" = 'language'
  AND "listed"."listed_as_id" IS NULL
  AND "listed"."audience" IS NULL
  AND "listed"."country" IS NULL
  AND "listed"."language" = "course"."language"
  AND (
    "listed"."target_language" = "course"."target_language"
    OR ("course"."slug" = 'arabic-reading' AND "listed"."slug" = 'arabic')
  );
