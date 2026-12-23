-- Company rows v2.14.0 wrote after 20261223180000_zoonk_for_brands ran have no organization. They get the one that
-- migration would have given them. Zoonk's library, the `ai` organization's, stays null.
UPDATE "library_chapters"
SET "organization_id" = "courses"."organization_id"
FROM "courses"
JOIN "organizations" ON "organizations"."id" = "courses"."organization_id"
WHERE "courses"."id" = "library_chapters"."home_course_id"
  AND "organizations"."slug" <> 'ai'
  AND "library_chapters"."organization_id" IS NULL;

UPDATE "library_lessons"
SET "organization_id" = "library_chapters"."organization_id"
FROM "library_chapters"
WHERE "library_chapters"."id" = "library_lessons"."home_chapter_id"
  AND "library_chapters"."organization_id" IS NOT NULL
  AND "library_lessons"."organization_id" IS NULL;

-- A question belongs to the lesson it was written for, the first to ask it, whoever asks it later.
UPDATE "items"
SET "organization_id" = "written_for"."organization_id"
FROM (
  SELECT DISTINCT ON ("step"."item_id") "step"."item_id", "lesson"."organization_id"
  FROM "library_steps" "step"
  JOIN "library_lessons" "lesson" ON "lesson"."id" = "step"."lesson_id"
  WHERE "step"."item_id" IN (
    SELECT "asked"."item_id"
    FROM "library_steps" "asked"
    JOIN "library_lessons" "company" ON "company"."id" = "asked"."lesson_id"
    WHERE "company"."organization_id" IS NOT NULL
  )
  ORDER BY "step"."item_id", "step"."created_at", "step"."id"
) "written_for"
WHERE "written_for"."item_id" = "items"."id"
  AND "written_for"."organization_id" IS NOT NULL
  AND "items"."organization_id" IS NULL;
