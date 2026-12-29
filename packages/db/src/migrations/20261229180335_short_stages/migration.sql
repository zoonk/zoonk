ALTER TABLE "plan_items" ADD COLUMN "stage_id" smallint;
ALTER TABLE "library_lessons" ADD COLUMN "cover_line" text;
ALTER TABLE "library_lessons" ADD COLUMN "icon_id" uuid;
ALTER TABLE "library_lessons" ADD COLUMN "set_title" text;
CREATE INDEX "library_lessons_icon_id_idx" ON "library_lessons" ("icon_id") WHERE (icon_id IS NOT NULL);
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_icon_id_fkey" FOREIGN KEY ("icon_id") REFERENCES "lesson_icons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
