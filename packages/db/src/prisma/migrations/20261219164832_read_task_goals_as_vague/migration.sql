UPDATE goal_understandings
SET result = jsonb_set(result, '{unclearReason}', '"vague"')
WHERE result ->> 'unclearReason' = 'task';

UPDATE onboarding_drafts
SET understanding = jsonb_set(understanding, '{unclearReason}', '"vague"')
WHERE understanding ->> 'unclearReason' = 'task';
