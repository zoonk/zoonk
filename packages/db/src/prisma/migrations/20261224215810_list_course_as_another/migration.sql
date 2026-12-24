-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "listed_as_id" UUID;

-- CreateIndex
CREATE INDEX "courses_listed_as_id_idx" ON "courses"("listed_as_id");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_listed_as_id_fkey" FOREIGN KEY ("listed_as_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The Library already had several courses on one subject, so each is listed as the course people
-- look for: the varieties a language goal's title made a second course of, the languages exams teach
-- as school subjects, and subjects named twice. Databases without both courses are left as they are.
UPDATE "courses" AS "course"
SET "listed_as_id" = "listed"."id"
FROM (
  VALUES
    ('ingles-americano-pt', 'ingles-pt'),
    ('lingua-inglesa-pt', 'ingles-pt'),
    ('lingua-francesa-pt', 'frances-pt'),
    ('lingua-espanhola-pt', 'espanhol-pt'),
    ('ingles-es-2', 'ingles-es'),
    ('mexican-spanish', 'spanish'),
    ('russian-language', 'russian'),
    ('contabilidade-geral-pt', 'contabilidade-pt'),
    ('calculo-diferencial-e-integral-pt', 'calculo-pt'),
    ('data-analysis', 'data-analytics'),
    ('ai', 'artificial-intelligence')
) AS "pair" ("slug", "listed_slug")
JOIN "organizations" AS "organization" ON "organization"."slug" = 'ai'
JOIN "courses" AS "listed"
  ON "listed"."organization_id" = "organization"."id" AND "listed"."slug" = "pair"."listed_slug"
WHERE "course"."organization_id" = "organization"."id"
  AND "course"."slug" = "pair"."slug"
  AND "course"."language" = "listed"."language"
  AND "course"."audience" IS NOT DISTINCT FROM "listed"."audience"
  AND "course"."country" IS NOT DISTINCT FROM "listed"."country"
  AND "course"."visibility" = 'public'
  AND "listed"."visibility" = 'public';

-- A course that teaches a language is filed under languages alone, as the details writer now does.
CREATE TEMP TABLE "refiled_courses" AS
SELECT "course"."id"
FROM "courses" AS "course"
JOIN "organizations" AS "organization" ON "organization"."id" = "course"."organization_id"
WHERE "organization"."slug" = 'ai'
  AND "course"."slug" IN (
    'lingua-inglesa-pt', 'lingua-francesa-pt', 'lingua-espanhola-pt', 'american-sign-language'
  )
  AND EXISTS (SELECT 1 FROM "course_categories" WHERE "course_id" = "course"."id");

DELETE FROM "course_categories"
WHERE "course_id" IN (SELECT "id" FROM "refiled_courses") AND "category" <> 'languages';

INSERT INTO "course_categories" ("course_id", "category")
SELECT "id", 'languages' FROM "refiled_courses"
ON CONFLICT ("course_id", "category") DO NOTHING;

DROP TABLE "refiled_courses";
