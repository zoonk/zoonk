-- Session numbers used to become memory facts, such as when in the day a learner gets more right
-- or which skill they keep missing. Those change as the learner practices, and the app reads them
-- fresh from their answers, so drop the facts and the follow-ups still owed to write more.
-- A fact from elsewhere that a session fact replaced comes back first, since deleting the session
-- fact would otherwise cascade to it.
UPDATE "memory_facts"
SET "status" = 'active', "superseded_by_id" = NULL
WHERE "status" = 'superseded'
  AND "source_ref"->>'kind' IS DISTINCT FROM 'session'
  AND "superseded_by_id" IN (SELECT "id" FROM "memory_facts" WHERE "source_ref"->>'kind' = 'session');

UPDATE "memory_facts"
SET "superseded_by_id" = NULL
WHERE "source_ref"->>'kind' IS DISTINCT FROM 'session'
  AND "superseded_by_id" IN (SELECT "id" FROM "memory_facts" WHERE "source_ref"->>'kind' = 'session');

DELETE FROM "memory_facts" WHERE "source_ref"->>'kind' = 'session';

DELETE FROM "follow_ups" WHERE "kind" = 'remember_session';
