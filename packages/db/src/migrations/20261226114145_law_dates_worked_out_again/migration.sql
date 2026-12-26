ALTER TABLE "teams_proofs" ADD COLUMN "law_read" text;
ALTER TABLE "teams_works" ADD COLUMN "is_day_picked" boolean DEFAULT false NOT NULL;