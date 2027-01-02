-- What an exam's jobs pay is looked up when its notice is checked, which is a month away for an exam
-- already held. Every exam with a page is due at the next daily check instead.
UPDATE "exam_blueprints" AS "reading"
SET "next_check_at" = CURRENT_TIMESTAMP
WHERE "reading"."next_check_at" > CURRENT_TIMESTAMP
  AND EXISTS (
    SELECT 1
    FROM "courses" AS "page"
    WHERE "page"."exam_id" = "reading"."exam_id" AND "page"."is_published"
  );
