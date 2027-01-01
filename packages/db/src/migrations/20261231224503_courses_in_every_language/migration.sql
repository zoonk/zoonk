ALTER TABLE "library_chapters" ADD COLUMN "original_id" uuid;
ALTER TABLE "library_lessons" ADD COLUMN "original_id" uuid;
CREATE INDEX "library_chapters_original_id_idx" ON "library_chapters" ("original_id");
CREATE INDEX "library_lessons_original_id_idx" ON "library_lessons" ("original_id");
ALTER TABLE "library_chapters" ADD CONSTRAINT "library_chapters_original_id_fkey" FOREIGN KEY ("original_id") REFERENCES "library_chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_original_id_fkey" FOREIGN KEY ("original_id") REFERENCES "library_lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A translation had its original's chapters and lessons in the same places, which is all that told them apart.
UPDATE "library_chapters" AS "chapter"
SET "original_id" = "original"."chapter_id"
FROM "academy_courses" AS "translation"
INNER JOIN "course_chapters" AS "placed" ON "placed"."course_id" = "translation"."course_id"
INNER JOIN "course_chapters" AS "original"
  ON "original"."course_id" = "translation"."original_id"
  AND "original"."level" = "placed"."level"
  AND "original"."position" = "placed"."position"
WHERE "chapter"."id" = "placed"."chapter_id";

UPDATE "library_lessons" AS "lesson"
SET "original_id" = "original"."lesson_id"
FROM "library_chapters" AS "chapter"
INNER JOIN "chapter_lessons" AS "placed" ON "placed"."chapter_id" = "chapter"."id"
INNER JOIN "chapter_lessons" AS "original"
  ON "original"."chapter_id" = "chapter"."original_id"
  AND "original"."position" = "placed"."position"
WHERE "chapter"."original_id" IS NOT NULL AND "lesson"."id" = "placed"."lesson_id";

-- Every translation there is was published as it was made.
UPDATE "academy_courses" AS "translation"
SET "position" = "original"."position"
FROM "academy_courses" AS "original"
WHERE "original"."course_id" = "translation"."original_id";
