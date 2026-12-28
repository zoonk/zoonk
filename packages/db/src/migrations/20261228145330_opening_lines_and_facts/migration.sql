CREATE TYPE "OpeningEmployment" AS ENUM('fullTime', 'partTime', 'contract', 'internship', 'temporary');
CREATE TYPE "OpeningPayPeriod" AS ENUM('hour', 'month', 'year');
CREATE TYPE "OpeningSection" AS ENUM('about', 'does', 'asks', 'plus', 'offers', 'steps', 'company');
CREATE TYPE "OpeningWorkMode" AS ENUM('onSite', 'hybrid', 'remote');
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
	"position" smallint NOT NULL,
	"section" "OpeningSection" NOT NULL
);
CREATE TABLE "opening_products" (
	"opening_id" uuid,
	"product_id" uuid,
	CONSTRAINT "opening_products_pkey" PRIMARY KEY("opening_id","product_id")
);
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
CREATE INDEX "opening_line_skills_skill_id_idx" ON "opening_line_skills" ("skill_id");
CREATE UNIQUE INDEX "opening_lines_opening_id_section_position_key" ON "opening_lines" ("opening_id","section","position");
CREATE INDEX "opening_products_product_id_idx" ON "opening_products" ("product_id");
ALTER TABLE "opening_line_skills" ADD CONSTRAINT "opening_line_skills_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "opening_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_line_skills" ADD CONSTRAINT "opening_line_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_line_words" ADD CONSTRAINT "opening_line_words_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "opening_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_lines" ADD CONSTRAINT "opening_lines_opening_id_fkey" FOREIGN KEY ("opening_id") REFERENCES "brand_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_products" ADD CONSTRAINT "opening_products_opening_id_fkey" FOREIGN KEY ("opening_id") REFERENCES "brand_openings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "opening_products" ADD CONSTRAINT "opening_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;