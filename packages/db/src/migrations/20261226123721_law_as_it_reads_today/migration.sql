ALTER TABLE "teams_assignments" ADD COLUMN "is_round_picked" boolean DEFAULT false NOT NULL;
ALTER TABLE "teams_proofs" DROP COLUMN "law_read";