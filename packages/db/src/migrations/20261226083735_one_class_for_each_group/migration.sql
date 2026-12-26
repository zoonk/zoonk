ALTER TABLE "teams_assignments" ADD COLUMN "apart" boolean DEFAULT false NOT NULL;
ALTER TABLE "teams_proofs" ADD COLUMN "law_group" text;
ALTER TABLE "teams_works" ADD COLUMN "law_group" text;
DROP INDEX "teams_works_open_training_key";
CREATE UNIQUE INDEX "teams_works_open_training_key" ON "teams_works" ("person_id","training_id",coalesce(law_group, '')) WHERE ((done_on IS NULL) AND (kind = 'training'::"TeamsGivenKind"));

-- A city a company said nobody works in is said with how many work there, since one with people in two cities has both laws.
UPDATE "teams_companies" SET "law_facts" = ("law_facts" - 'notIn') || jsonb_build_object('cities', (
  SELECT coalesce(jsonb_object_agg(said.name, 'none'), '{}'::jsonb)
  FROM jsonb_array_elements_text("law_facts" -> 'notIn') AS said(name)
))
WHERE jsonb_typeof("law_facts" -> 'notIn') = 'array';
