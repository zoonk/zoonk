CREATE TABLE "brand_lesson_drafts" (
	"draft" jsonb NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid,
	"live" jsonb,
	"organization_id" uuid NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE INDEX "brand_lesson_drafts_lesson_id_idx" ON "brand_lesson_drafts" ("lesson_id");
CREATE UNIQUE INDEX "brand_lesson_drafts_organization_id_lesson_id_key" ON "brand_lesson_drafts" ("organization_id","lesson_id");
ALTER TABLE "brand_lesson_drafts" ADD CONSTRAINT "brand_lesson_drafts_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lesson_drafts" ADD CONSTRAINT "brand_lesson_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;