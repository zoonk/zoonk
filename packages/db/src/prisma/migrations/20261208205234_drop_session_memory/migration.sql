-- Session numbers used to become noticed learning facts, such as when in the day a learner gets
-- more right or which skill they keep missing. Those change as the learner practices, and the app
-- reads them fresh from their answers, so drop the facts and the follow-ups still owed to write
-- more. A learner's edit makes a fact `said` while keeping its source, so their own words stay.
CREATE TEMP TABLE "session_memory_facts" AS
SELECT "id", "superseded_by_id" FROM "memory_facts"
WHERE "origin" = 'noticed' AND "category" = 'learning' AND "source_ref"->>'kind' = 'session';

-- Deleting a session fact would cascade to the fact it replaced. That fact follows the session
-- facts' replacements to the first one that stays: it's replaced by that one, or comes back when
-- the session fact was still current.
CREATE TEMP TABLE "kept_successors" AS
WITH RECURSIVE "hop" ("fact_id", "next_id") AS (
  SELECT "id", "superseded_by_id" FROM "memory_facts"
  WHERE "superseded_by_id" IN (SELECT "id" FROM "session_memory_facts")
    AND "id" NOT IN (SELECT "id" FROM "session_memory_facts")
  UNION ALL
  SELECT "hop"."fact_id", "session"."superseded_by_id"
  FROM "hop" JOIN "session_memory_facts" AS "session" ON "session"."id" = "hop"."next_id"
)
SELECT "fact_id", "next_id" FROM "hop"
WHERE "next_id" IS NULL OR "next_id" NOT IN (SELECT "id" FROM "session_memory_facts");

UPDATE "memory_facts"
SET
  "superseded_by_id" = "kept_successors"."next_id",
  "status" = CASE
    WHEN "kept_successors"."next_id" IS NULL AND "memory_facts"."status" = 'superseded'
      THEN 'active'::"MemoryFactStatus"
    ELSE "memory_facts"."status"
  END
FROM "kept_successors"
WHERE "memory_facts"."id" = "kept_successors"."fact_id";

DELETE FROM "memory_facts" WHERE "id" IN (SELECT "id" FROM "session_memory_facts");

DELETE FROM "follow_ups" WHERE "kind" = 'remember_session';

DROP TABLE "kept_successors";
DROP TABLE "session_memory_facts";
