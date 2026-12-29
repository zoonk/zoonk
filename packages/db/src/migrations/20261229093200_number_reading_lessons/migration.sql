-- A script's one alphabet lesson is now the first of its reading lessons, which count from 1. One
-- nobody finished writing keeps its old key, since it has no words of its own to show.
UPDATE "library_lessons"
SET "identity_key" = "identity_key" || ':1'
WHERE "identity_key" ~ '^alphabet:[a-z]+-[A-Z][a-z]{3}$'
  AND "content_status" = 'completed';
