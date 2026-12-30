CREATE TYPE "DraftAskKind" AS ENUM('recording', 'page', 'language');
CREATE TYPE "DraftAskProblem" AS ENUM('no_steps', 'no_pictures', 'unreadable', 'broke');
CREATE TYPE "DraftAskState" AS ENUM('reading', 'cutting', 'ready', 'failed');
ALTER TYPE "FollowUpKind" ADD VALUE 'draft_company_lesson';
CREATE TABLE "brand_draft_asks" (
	"asked_by_id" uuid,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"draft_id" uuid,
	"id" uuid PRIMARY KEY,
	"input" jsonb NOT NULL,
	"is_free" boolean DEFAULT false NOT NULL,
	"kind" "DraftAskKind" NOT NULL,
	"organization_id" uuid NOT NULL,
	"problem" "DraftAskProblem",
	"recording_url" text,
	"state" "DraftAskState" DEFAULT 'reading'::"DraftAskState" NOT NULL,
	"steps" jsonb,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE INDEX "brand_draft_asks_asked_by_id_idx" ON "brand_draft_asks" ("asked_by_id");
CREATE INDEX "brand_draft_asks_draft_id_idx" ON "brand_draft_asks" ("draft_id");
CREATE INDEX "brand_draft_asks_organization_id_created_at_idx" ON "brand_draft_asks" ("organization_id","created_at");
CREATE INDEX "brand_draft_asks_state_updated_at_idx" ON "brand_draft_asks" ("state","updated_at");
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_asked_by_id_fkey" FOREIGN KEY ("asked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "brand_lesson_drafts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "brand_draft_asks" ADD CONSTRAINT "brand_draft_asks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;