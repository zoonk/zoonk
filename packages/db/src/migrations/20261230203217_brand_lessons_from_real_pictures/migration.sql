CREATE TABLE "brand_attachments" (
	"clip_digest" text,
	"clip_url" text,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"digest" text NOT NULL,
	"duration_ms" integer,
	"height" integer NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"media_asset_id" uuid,
	"organization_id" uuid NOT NULL,
	"uploaded_by_id" uuid,
	"url" text NOT NULL,
	"width" integer NOT NULL
);
CREATE TABLE "brand_finishes" (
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
CREATE TABLE "brand_screen_days" (
	"day" date,
	"reached" integer DEFAULT 0 NOT NULL,
	"step_id" uuid,
	CONSTRAINT "brand_screen_days_pkey" PRIMARY KEY("step_id","day")
);
ALTER TABLE "brand_problems" ADD COLUMN "ask_count" integer DEFAULT 0 NOT NULL;
ALTER TABLE "brand_problems" ADD COLUMN "from_visitor" boolean DEFAULT false NOT NULL;
ALTER TABLE "media_assets" ADD COLUMN "clip_url" text;
CREATE INDEX "brand_attachments_media_asset_id_idx" ON "brand_attachments" ("media_asset_id");
CREATE INDEX "brand_attachments_organization_id_created_at_idx" ON "brand_attachments" ("organization_id","created_at");
CREATE INDEX "brand_attachments_uploaded_by_id_idx" ON "brand_attachments" ("uploaded_by_id");
CREATE INDEX "brand_finishes_organization_id_finished_at_idx" ON "brand_finishes" ("organization_id","finished_at");
ALTER TABLE "brand_attachments" ADD CONSTRAINT "brand_attachments_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_attachments" ADD CONSTRAINT "brand_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_attachments" ADD CONSTRAINT "brand_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_finishes" ADD CONSTRAINT "brand_finishes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_finishes" ADD CONSTRAINT "brand_finishes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_lesson_days" ADD CONSTRAINT "brand_lesson_days_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_screen_days" ADD CONSTRAINT "brand_screen_days_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;