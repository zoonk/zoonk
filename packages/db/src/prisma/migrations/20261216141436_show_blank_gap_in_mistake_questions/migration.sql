-- A missed fill-in-the-blank screen with no instruction saved its template as the question, so the
-- notebook printed the "[BLANK]" marker. The question now shows the blank as a gap, as new misses
-- save it.
UPDATE "mistakes"
SET "snapshot" = jsonb_set(
  "snapshot",
  '{question}',
  to_jsonb(replace("snapshot"->>'question', '[BLANK]', '______'))
)
WHERE "snapshot"->>'question' LIKE '%[BLANK]%';
