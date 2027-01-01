-- A product's lessons and courses stand in one order, where why it's worth it came before how to use it.
UPDATE "academy_courses" AS "placed"
SET "position" = "ordered"."place"
FROM (
  SELECT
    "academy_courses"."course_id",
    row_number() OVER (
      PARTITION BY "courses"."organization_id"
      ORDER BY
        "academy_courses"."kind" = 'howTo',
        "academy_courses"."position",
        "academy_courses"."course_id"
    ) - 1 AS "place"
  FROM "academy_courses"
  INNER JOIN "courses" ON "courses"."id" = "academy_courses"."course_id"
  WHERE "academy_courses"."original_id" IS NULL AND "academy_courses"."position" IS NOT NULL
) AS "ordered"
WHERE "placed"."course_id" = "ordered"."course_id";
