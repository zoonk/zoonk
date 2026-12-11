-- Days saved before the plan took over missed questions may hold fixMistake and pattern missions,
-- which reads already left out. They're dropped, so a day's missions hold only today's kinds.
UPDATE "study_sessions"
SET "missions" = jsonb_set(
  "missions",
  '{picks}',
  COALESCE(
    (
      SELECT jsonb_agg("pick" ORDER BY "position")
      FROM jsonb_array_elements("missions"->'picks') WITH ORDINALITY AS "saved"("pick", "position")
      WHERE "pick"->>'kind' NOT IN ('fixMistake', 'pattern')
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_typeof("missions"->'picks') = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements("missions"->'picks') AS "saved"("pick")
    WHERE "pick"->>'kind' IN ('fixMistake', 'pattern')
  );
