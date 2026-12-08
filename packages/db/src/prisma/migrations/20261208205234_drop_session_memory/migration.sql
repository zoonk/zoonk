-- Session numbers used to become noticed learning facts, such as when in the day a learner gets
-- more right or which skill they keep missing. Those change as the learner practices, and the app
-- reads them fresh from their answers, so drop the facts and the follow-ups still owed to write
-- more. Nothing else writes a noticed learning fact, and a learner's edit makes a fact `said`, so
-- their own words stay. A fact one of these replaced comes back first, since deleting it would
-- otherwise cascade to the fact it replaced.
UPDATE "memory_facts"
SET "status" = 'active', "superseded_by_id" = NULL
WHERE "status" = 'superseded'
  AND NOT ("origin" = 'noticed' AND "category" = 'learning')
  AND "superseded_by_id" IN (
    SELECT "id" FROM "memory_facts" WHERE "origin" = 'noticed' AND "category" = 'learning'
  );

UPDATE "memory_facts"
SET "superseded_by_id" = NULL
WHERE NOT ("origin" = 'noticed' AND "category" = 'learning')
  AND "superseded_by_id" IN (
    SELECT "id" FROM "memory_facts" WHERE "origin" = 'noticed' AND "category" = 'learning'
  );

DELETE FROM "memory_facts" WHERE "origin" = 'noticed' AND "category" = 'learning';

DELETE FROM "follow_ups" WHERE "kind" = 'remember_session';
