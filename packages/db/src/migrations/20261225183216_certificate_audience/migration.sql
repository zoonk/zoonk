-- A certificate names its first level as its course does, so the ones earned from a course for
-- professionals keep that, as new ones do. It takes only these rows' locks.
UPDATE "certificates"
SET "details" = "certificates"."details" || jsonb_build_object('audience', "courses"."audience")
FROM "courses"
WHERE "courses"."id" = "certificates"."course_id"
  AND "certificates"."kind" = 'course'
  AND "courses"."audience" IS NOT NULL;
