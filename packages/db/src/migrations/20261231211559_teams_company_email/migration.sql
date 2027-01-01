-- Teams isn't released, so these are the made-up companies of the test version. Whoever logged in has their account's email, unless another of the people there now has it: whoever left takes it from nobody.
UPDATE "teams_people" AS person SET "email" = lower("users"."email") FROM "users" WHERE person."user_id" = "users"."id" AND person."email" IS NULL AND NOT (person."left_on" IS NULL AND EXISTS (SELECT 1 FROM "teams_people" AS other WHERE other."organization_id" = person."organization_id" AND other."left_on" IS NULL AND other."email" = lower("users"."email")));
-- Whoever left with neither stays on the company's records, and nobody writes to them.
UPDATE "teams_people" SET "email" = "id" || '@left.invalid' WHERE "email" IS NULL AND "left_on" IS NOT NULL;
-- Nobody else without one can stay. Where a record names them, only the whole company can go.
DO $$
DECLARE person RECORD;
BEGIN
  FOR person IN SELECT "id", "organization_id" FROM "teams_people" WHERE "email" IS NULL LOOP
    BEGIN
      DELETE FROM "teams_people" WHERE "id" = person."id";
    EXCEPTION WHEN foreign_key_violation THEN
      DELETE FROM "teams_companies" WHERE "organization_id" = person."organization_id";
    END;
  END LOOP;
END $$;
-- A list added before says how many it added, so it can still be undone.
UPDATE "teams_imports" SET "made" = "made" || jsonb_build_object('addedCount', jsonb_array_length("made"->'added')) WHERE "kind" = 'people' AND jsonb_typeof("made"->'added') = 'array' AND NOT "made" ? 'addedCount';
ALTER TABLE "teams_people" DROP COLUMN "apart_from";
ALTER TABLE "teams_people" DROP COLUMN "became_one_at";
ALTER TABLE "teams_people" DROP COLUMN "was_also";
ALTER TABLE "teams_people" ALTER COLUMN "email" SET NOT NULL;
