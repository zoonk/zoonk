-- Teams isn't released, so these are the made-up companies of the test version. Whoever logged in has their account's email.
UPDATE "teams_people" AS person SET "email" = lower("users"."email") FROM "users" WHERE person."user_id" = "users"."id" AND person."email" IS NULL AND NOT EXISTS (SELECT 1 FROM "teams_people" AS other WHERE other."organization_id" = person."organization_id" AND other."email" = lower("users"."email"));
-- Nobody else without one can stay. Where a record names them, only the whole company can go.
DO $$
DECLARE person RECORD;
BEGIN
  FOR person IN SELECT "id", "organization_id" FROM "teams_people" WHERE "email" IS NULL LOOP
    BEGIN
      DELETE FROM "teams_people" WHERE "id" = person."id";
    EXCEPTION WHEN OTHERS THEN
      DELETE FROM "teams_companies" WHERE "organization_id" = person."organization_id";
    END;
  END LOOP;
END $$;
ALTER TABLE "teams_people" DROP COLUMN "apart_from";
ALTER TABLE "teams_people" DROP COLUMN "became_one_at";
ALTER TABLE "teams_people" DROP COLUMN "was_also";
ALTER TABLE "teams_people" ALTER COLUMN "email" SET NOT NULL;
