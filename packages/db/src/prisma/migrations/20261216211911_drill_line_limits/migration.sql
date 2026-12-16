-- A short writing exercise asked for its length in its words ("in up to five lines") and stored no
-- line limit, so the screen counted words. New ones store the limit; the ones already written that
-- ask for five lines get it.
UPDATE "items"
SET "content" = jsonb_set("content", '{writing,lines}', '5'::jsonb)
WHERE "format" = 'essay'
  AND "content"->'writing'->>'unit' = 'drill'
  AND jsonb_typeof("content"->'writing'->'lines') = 'null'
  AND "content"->>'question' ~* '(cinco|five|5) (linhas|lines)';
