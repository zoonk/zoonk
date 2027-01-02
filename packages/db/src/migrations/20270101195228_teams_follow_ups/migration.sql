-- `IF NOT EXISTS`: a database that ran an older copy of this has them, and main's rebuild of the list took the first two away.
ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'teams' BEFORE 'draft_company_lesson';
ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'remove_files' BEFORE 'draft_company_lesson';
ALTER TABLE "teams_people" ADD COLUMN IF NOT EXISTS "drawn_face" text;
