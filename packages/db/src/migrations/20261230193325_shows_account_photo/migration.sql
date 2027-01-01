ALTER TYPE "FollowUpKind" ADD VALUE 'keep_google_photo' BEFORE 'make_chapter_mind_map';
ALTER TABLE "profiles" ALTER COLUMN "shows_photo" SET DEFAULT true;
-- Off meant nobody chose it: without a photo of ours there was no switch to turn. Only private pages,
-- whose owners see the switch before they publish.
UPDATE "profiles" SET "shows_photo" = true
FROM "users"
WHERE "users"."id" = "profiles"."user_id"
  AND NOT "profiles"."shows_photo"
  AND "profiles"."published_at" IS NULL
  AND (
    "users"."image" IS NULL
    OR "users"."image" LIKE 'https://lh%.googleusercontent.com/%'
  );
