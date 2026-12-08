-- Session numbers used to become noticed learning facts, such as when in the day a learner gets
-- more right or which skill they keep missing. Those change as the learner practices, and the app
-- reads them fresh from their answers, so drop the facts and the follow-ups still owed to write
-- more. A learner's edit makes a fact `said` while keeping its source, so their own words stay.
CREATE TEMP TABLE "session_memory_facts" AS
SELECT "id" FROM "memory_facts"
WHERE "origin" = 'noticed' AND "category" = 'learning' AND "source_ref"->>'kind' = 'session';

-- A fact one of these replaced comes back, since deleting it would cascade to that fact.
UPDATE "memory_facts"
SET "status" = 'active', "superseded_by_id" = NULL
WHERE "status" = 'superseded'
  AND "id" NOT IN (SELECT "id" FROM "session_memory_facts")
  AND "superseded_by_id" IN (SELECT "id" FROM "session_memory_facts");

UPDATE "memory_facts"
SET "superseded_by_id" = NULL
WHERE "id" NOT IN (SELECT "id" FROM "session_memory_facts")
  AND "superseded_by_id" IN (SELECT "id" FROM "session_memory_facts");

DELETE FROM "memory_facts" WHERE "id" IN (SELECT "id" FROM "session_memory_facts");

DELETE FROM "follow_ups" WHERE "kind" = 'remember_session';

DROP TABLE "session_memory_facts";
