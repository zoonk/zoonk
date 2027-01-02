ALTER TABLE "teams_assignments" ADD COLUMN "apart" boolean DEFAULT false NOT NULL;
ALTER TABLE "teams_proofs" ADD COLUMN "law_group" text;
ALTER TABLE "teams_works" ADD COLUMN "law_group" text;
DROP INDEX "teams_works_open_training_key";
CREATE UNIQUE INDEX "teams_works_open_training_key" ON "teams_works" ("person_id","training_id",coalesce(law_group, '')) WHERE ((done_on IS NULL) AND (kind = 'training'::"TeamsGivenKind"));
