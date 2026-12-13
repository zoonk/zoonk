-- Onboarding's Back returns to every answered question. A goal that doesn't ask whose country it's
-- for refuses a country answer, so a country question listed as answered there left the learner on
-- a question that could never save.
UPDATE "goals"
SET "details" = jsonb_set("details", '{answered}', ("details"->'answered') - 'contentCountry')
WHERE jsonb_typeof("details"->'answered') = 'array'
  AND "details"->'answered' ? 'contentCountry'
  AND NOT (
    "kind" IN ('learn', 'exam')
    AND "details"->'countryDependent' = 'true'::jsonb
  );
