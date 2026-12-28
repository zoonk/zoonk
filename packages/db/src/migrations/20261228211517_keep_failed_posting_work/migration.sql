CREATE TABLE "posting_work" (
	"done_at" timestamp(3),
	"failures" smallint DEFAULT 0 NOT NULL,
	"id" text PRIMARY KEY,
	"organization_id" uuid NOT NULL,
	"revision" text NOT NULL
);
CREATE INDEX "posting_work_organization_id_idx" ON "posting_work" ("organization_id");ALTER TABLE "posting_work" ADD CONSTRAINT "posting_work_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;