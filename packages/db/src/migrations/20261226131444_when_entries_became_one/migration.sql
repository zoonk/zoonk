ALTER TABLE "teams_people" ADD COLUMN "became_one_at" timestamp(3);
ALTER TABLE "teams_people" ADD COLUMN "was_also" uuid[] DEFAULT '{}'::uuid[] NOT NULL;