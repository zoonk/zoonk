-- A goal written again titled its courses afresh, so a broader, reworded or re-scoped title became
-- a second public course and the goal moved to it: "Multivariable calculus" and its pending
-- "Vector calculus" to "Multivariable and Vector Calculus", Portugal's "Medicina reprodutiva" to a
-- country-neutral one, and "Session Initiation Protocol (SIP)" to "Session Initiation Protocol".
-- Each copy keeps the course its goal studies now, whose chapters already cover the earlier one's.
-- Whatever still points at an earlier course moves to the kept one, the chapters both list keep
-- their home there, and the earlier course is removed; its other chapters stay in the Library.
DO $$
DECLARE
  "copy" RECORD;
BEGIN
  FOR "copy" IN
    SELECT "pair"."old_id", "pair"."kept_id"
    FROM (
      VALUES
        ('01a246de-2c89-7a22-95b4-13cd73f6f5f2'::uuid, '01a2526c-36fa-7379-894d-85c29268105b'::uuid),
        ('01a246df-4559-74e6-83c5-58d502996959'::uuid, '01a2526c-36fa-7379-894d-85c29268105b'::uuid),
        ('01a222b7-38c8-76fa-a215-521babaf651f'::uuid, '01a22979-4e37-75bf-8362-7e7d4f5ac141'::uuid),
        ('01a1ebb8-7a06-780a-8ab7-f672cca0ba36'::uuid, '01a22978-f768-790a-9c9a-3c8a54d238f3'::uuid)
    ) AS "pair" ("old_id", "kept_id")
    JOIN "courses" AS "old" ON "old"."id" = "pair"."old_id"
    JOIN "courses" AS "kept" ON "kept"."id" = "pair"."kept_id"
  LOOP
    UPDATE "library_chapters" AS "chapter"
    SET "home_course_id" = "copy"."kept_id"
    WHERE "chapter"."home_course_id" = "copy"."old_id"
      AND EXISTS (
        SELECT 1 FROM "course_chapters"
        WHERE "course_id" = "copy"."kept_id" AND "chapter_id" = "chapter"."id"
      )
      AND NOT EXISTS (
        SELECT 1 FROM "library_chapters" AS "other"
        WHERE "other"."home_course_id" = "copy"."kept_id" AND "other"."slug" = "chapter"."slug"
      );

    UPDATE "goals" SET "primary_course_id" = "copy"."kept_id"
    WHERE "primary_course_id" = "copy"."old_id";

    UPDATE "goals" SET "source_course_id" = "copy"."kept_id"
    WHERE "source_course_id" = "copy"."old_id";

    UPDATE "library_lessons" SET "go_further_course_id" = "copy"."kept_id"
    WHERE "go_further_course_id" = "copy"."old_id";

    UPDATE "goals"
    SET "opening_skill" = replace("opening_skill"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "opening_skill"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "goals"
    SET "details" = replace("details"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "details"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "plans"
    SET "graph" = replace("graph"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "graph"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "plan_changes"
    SET "payload" = replace("payload"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "payload"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "plan_change_snapshots"
    SET "plan" = replace("plan"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "plan"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "localized_exam_skill_graphs"
    SET "graph" = replace("graph"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "graph"::text LIKE '%' || "copy"."old_id"::text || '%';

    UPDATE "language_skill_graphs"
    SET "graph" = replace("graph"::text, "copy"."old_id"::text, "copy"."kept_id"::text)::jsonb
    WHERE "graph"::text LIKE '%' || "copy"."old_id"::text || '%';

    DELETE FROM "courses" WHERE "id" = "copy"."old_id";
  END LOOP;
END $$;
