-- An older plan held a set of questions once a week, with no fight, call or mock. No plan makes one
-- and no app has its screen anymore, so each reads as the practice it was.
UPDATE "study_session_blocks"
SET "kind" = 'practice',
  "payload" = replace(
    ("payload" - 'checkpoint')::text,
    '"taskKind": "checkpoint"',
    '"taskKind": "practice"'
  )::jsonb
WHERE "payload" #>> '{checkpoint,kind}' = 'weekly'
  AND "payload" #>> '{checkpoint,mock}' = 'false'
  AND NOT "payload" -> 'checkpoint' ?| ARRAY['call', 'unitCall', 'weeklyActivity'];

-- Its mission is the Trickster's, which every plan picks as `challenge`.
UPDATE "study_session_blocks"
SET "payload" = replace("payload"::text, '"weeklyChallenge"', '"challenge"')::jsonb
WHERE "payload"::text LIKE '%"weeklyChallenge"%';

UPDATE "study_sessions"
SET "missions" = replace("missions"::text, '"weeklyChallenge"', '"challenge"')::jsonb
WHERE "missions"::text LIKE '%"weeklyChallenge"%';
