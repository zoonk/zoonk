-- A course test started before tests searched the course kept its finished parts and could stay
-- open after its last part. Finishing it again only closed it, so it ends now. The lessons its parts
-- skipped stay in the plan's changes.
UPDATE "goals"
SET "details" = jsonb_set(
  "details",
  '{placementTest}',
  (("details"->'placementTest') - 'finishedParts')
    || CASE
      WHEN jsonb_typeof("details"->'placementTest'->'attempt') = 'object'
        AND NOT ("details"->'placementTest'->'attempt' ? 'search')
      THEN '{"attempt": null}'::jsonb
      ELSE '{}'::jsonb
    END
)
WHERE jsonb_typeof("details"->'placementTest') = 'object'
  AND (
    "details"->'placementTest' ? 'finishedParts'
    OR (
      jsonb_typeof("details"->'placementTest'->'attempt') = 'object'
      AND NOT ("details"->'placementTest'->'attempt' ? 'search')
    )
  );
