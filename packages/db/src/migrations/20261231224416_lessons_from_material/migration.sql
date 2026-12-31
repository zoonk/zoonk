ALTER TYPE "DraftAskKind" RENAME VALUE 'page' TO 'material';
ALTER TYPE "DraftAskKind" ADD VALUE 'course' BEFORE 'language';
ALTER TYPE "DraftAskKind" ADD VALUE 'lesson' BEFORE 'language';
ALTER TYPE "DraftAskProblem" RENAME VALUE 'no_pictures' TO 'no_lesson';
ALTER TYPE "DraftAskProblem" ADD VALUE 'made_up' BEFORE 'unreadable';
ALTER TYPE "DraftAskProblem" ADD VALUE 'missing' BEFORE 'unreadable';
ALTER TYPE "DraftAskProblem" ADD VALUE 'too_much' BEFORE 'unreadable';
ALTER TABLE "brand_draft_asks" ADD COLUMN "lesson_id" uuid;
ALTER TABLE "brand_draft_asks" ADD COLUMN "report" jsonb;
-- One help page is one of the links a lesson is written from.
UPDATE "brand_draft_asks"
SET "input" = ("input" - 'url') || jsonb_build_object(
  'kind', 'material',
  'links', jsonb_build_array("input" -> 'url'),
  'pictureIds', '[]'::jsonb,
  'documentIds', '[]'::jsonb
)
WHERE "input" ->> 'kind' = 'page';
CREATE INDEX "brand_draft_asks_lesson_id_idx" ON "brand_draft_asks" ("lesson_id");
CREATE UNIQUE INDEX "brand_draft_asks_lesson_id_reading_key" ON "brand_draft_asks" ("lesson_id") WHERE (state = 'reading'::"DraftAskState");
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
