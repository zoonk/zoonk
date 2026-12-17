-- Short writing exercises are gone: nothing has planned one since the dated plan became sets of
-- lessons, and every writing block is now a whole answer. The few exercises written before then
-- go with them, with the blocks that held them and everything their answers left behind.
DELETE FROM "mistakes"
WHERE "item_id" IN (
    SELECT "id" FROM "items"
    WHERE "format" = 'essay' AND "content"->'writing'->>'unit' = 'drill'
  )
  OR "attempt_id" IN (
    SELECT "attempts"."id" FROM "attempts"
    JOIN "items" ON "items"."id" = "attempts"."item_id"
    WHERE "items"."format" = 'essay' AND "items"."content"->'writing'->>'unit' = 'drill'
  );

DELETE FROM "attempts"
WHERE "item_id" IN (
  SELECT "id" FROM "items"
  WHERE "format" = 'essay' AND "content"->'writing'->>'unit' = 'drill'
);

DELETE FROM "writing_admissions"
WHERE "item_ids" && ARRAY(
  SELECT "id" FROM "items"
  WHERE "format" = 'essay' AND "content"->'writing'->>'unit' = 'drill'
);

DELETE FROM "items"
WHERE "format" = 'essay' AND "content"->'writing'->>'unit' = 'drill';

DELETE FROM "study_session_blocks"
WHERE "kind" = 'produce' AND "payload"->'writing'->>'unit' = 'drill';
