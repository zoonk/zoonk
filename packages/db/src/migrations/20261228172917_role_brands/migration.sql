ALTER TYPE "FollowUpKind" ADD VALUE 'find_role_brands' BEFORE 'make_chapter_mind_map';
CREATE TABLE "brand_lookups" (
	"finished_at" timestamp(3),
	"key" text PRIMARY KEY,
	"organization_id" uuid,
	"run_id" text NOT NULL
);

ALTER TABLE "organizations" ADD COLUMN "logo_color" varchar(7);
ALTER TABLE "profile_roles" ADD COLUMN "lookup_key" text;
ALTER TABLE "profiles" ADD COLUMN "brand_lookup_day" date;
ALTER TABLE "profiles" ADD COLUMN "brand_lookups" smallint DEFAULT 0 NOT NULL;
CREATE INDEX "brand_lookups_organization_id_idx" ON "brand_lookups" ("organization_id");
CREATE INDEX "profile_roles_lookup_key_idx" ON "profile_roles" ("lookup_key") WHERE lookup_key IS NOT NULL;
ALTER TABLE "brand_lookups" ADD CONSTRAINT "brand_lookups_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;