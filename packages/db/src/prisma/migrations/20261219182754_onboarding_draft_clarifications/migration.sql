-- AlterTable
ALTER TABLE "onboarding_drafts" ADD COLUMN     "clarifications" JSONB NOT NULL DEFAULT '[]';
