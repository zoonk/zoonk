-- One transaction, so an interrupted run leaves nothing half done.
BEGIN;

-- Study sessions no longer ask placement questions. A block still open with some ends, so the
-- learner's next stop starts without them.
UPDATE "study_session_blocks"
SET "status" = 'skipped'
WHERE "status" = 'active'
  AND jsonb_typeof("payload"->'placementItemIds') = 'array'
  AND jsonb_array_length("payload"->'placementItemIds') > 0;

-- A finished block's placement questions stay in it as its own questions, so it still shows every
-- question the learner answered.
UPDATE "study_session_blocks"
SET "payload" = jsonb_set(
  "payload",
  '{itemIds}',
  ("payload"->'placementItemIds')
    || CASE
      WHEN jsonb_typeof("payload"->'itemIds') = 'array' THEN "payload"->'itemIds'
      ELSE '[]'::jsonb
    END
)
WHERE jsonb_typeof("payload"->'placementItemIds') = 'array'
  AND jsonb_array_length("payload"->'placementItemIds') > 0;

UPDATE "study_session_blocks"
SET "payload" = ("payload" - 'placementItemIds') - 'placementRecheckItemIds'
WHERE "payload" ? 'placementItemIds' OR "payload" ? 'placementRecheckItemIds';

-- Nothing owes a session's placement settlement any more.
DELETE FROM "follow_ups" WHERE "kind" = 'settle_session_plan';

COMMIT;
