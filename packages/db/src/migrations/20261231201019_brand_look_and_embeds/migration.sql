CREATE TABLE "brand_fonts" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"files" jsonb NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"metrics" jsonb NOT NULL,
	"name" text NOT NULL,
	"organization_id" uuid NOT NULL
);
ALTER TABLE "brand_lesson_days" ADD COLUMN "embedded_finished" integer DEFAULT 0 NOT NULL;
ALTER TABLE "brand_lesson_days" ADD COLUMN "embedded_opened" integer DEFAULT 0 NOT NULL;
ALTER TABLE "brand_lesson_days" ADD COLUMN "embedded_went_on" integer DEFAULT 0 NOT NULL;
ALTER TABLE "brand_sites" ADD COLUMN "look" jsonb;
CREATE INDEX "brand_fonts_organization_id_created_at_idx" ON "brand_fonts" ("organization_id","created_at");
ALTER TABLE "brand_fonts" ADD CONSTRAINT "brand_fonts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
