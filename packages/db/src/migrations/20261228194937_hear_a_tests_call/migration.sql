ALTER TABLE "skill_tests" ADD COLUMN "heard" jsonb DEFAULT '{}' NOT NULL;
ALTER TABLE "skill_tests" ADD COLUMN "paused_at" timestamp(3);
ALTER TABLE "skill_tests" ALTER COLUMN "due_at" SET NOT NULL;