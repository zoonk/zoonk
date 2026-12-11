-- One transaction, so an interrupted run leaves nothing half done.
BEGIN;

-- Changes saved while the plan ran on dates may hold operations on daily minutes, weekly events
-- and phase dates, which nothing applies or shows any more. They leave each change's operations.
UPDATE "plan_changes"
SET "payload" = jsonb_set(
  "payload",
  '{operations}',
  COALESCE(
    (
      SELECT jsonb_agg("operation" ORDER BY "position")
      FROM jsonb_array_elements("payload"->'operations') WITH ORDINALITY AS "saved"("operation", "position")
      WHERE "operation"->>'kind' NOT IN (
        'setDailyMinutes', 'setWeekdayMinutes', 'addLightWeek', 'moveWeeklyEvent', 'fitLessons',
        'fitPhaseDates'
      )
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_typeof("payload"->'operations') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements("payload"->'operations') AS "saved"("operation")
    WHERE "operation"->>'kind' IN (
      'setDailyMinutes', 'setWeekdayMinutes', 'addLightWeek', 'moveWeeklyEvent', 'fitLessons',
      'fitPhaseDates'
    )
  );

-- A lesson held back while the plan ran on dates recorded its removal as an estimate update. It's
-- recorded as the coverage change a held lesson records now, so a retry of that hold finds it.
UPDATE "plan_changes"
SET "kind" = 'coverageChanged'
WHERE "kind" = 'estimateUpdated' AND "payload" ? 'lessonHoldKey';

COMMIT;
