-- Before `draft_company_lesson`, where a database that already ran an older copy of this has them.
ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'teams' BEFORE 'draft_company_lesson';
ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'remove_files' BEFORE 'draft_company_lesson';
ALTER TABLE "teams_people" ADD COLUMN IF NOT EXISTS "drawn_face" text;
