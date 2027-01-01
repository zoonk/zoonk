ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'teams';
ALTER TYPE "FollowUpKind" ADD VALUE IF NOT EXISTS 'remove_files';
ALTER TABLE "teams_people" ADD COLUMN IF NOT EXISTS "drawn_face" text;
