-- A language goal studied to talk with people leans its plan toward speaking. Goals that picked
-- talking as their reason before the focus existed start there; every other goal stays balanced.
UPDATE "goals"
SET "details" = "details" || '{"languageFocus": "conversation"}'::jsonb
WHERE "kind" = 'language'
  AND "details"->>'reason' = 'talk'
  AND NOT ("details" ? 'languageFocus');
