-- AlterEnum
ALTER TYPE "PlanItemKind" ADD VALUE 'practice';

-- DropForeignKey
ALTER TABLE "goal_set_stops" DROP CONSTRAINT "goal_set_stops_block_id_fkey";

-- DropForeignKey
ALTER TABLE "goal_set_stops" DROP CONSTRAINT "goal_set_stops_set_id_fkey";

-- DropForeignKey
ALTER TABLE "goal_sets" DROP CONSTRAINT "goal_sets_goal_id_fkey";

-- AlterTable
ALTER TABLE "plan_items" ADD COLUMN     "stage" SMALLINT,
ALTER COLUMN "phase" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "last_stage" SMALLINT NOT NULL DEFAULT 0;

-- A skipped lesson now means the learner skipped it, which no release could do to a plan before. A
-- withdrawn lesson leaves the plan, and any other one is to do again.
DELETE FROM "plan_items"
USING "library_lessons"
WHERE "library_lessons"."id" = "plan_items"."lesson_id"
  AND "library_lessons"."set_aside_at" IS NOT NULL
  AND "plan_items"."status" IN ('todo', 'skipped');

UPDATE "plan_items" SET "status" = 'todo' WHERE "kind" = 'lesson' AND "status" = 'skipped';

-- A mock, an essay or an all-topic test was known by its set; its block says it now, with how many
-- lessons the learner had studied when it came up, which spaces the next one.
UPDATE "study_session_blocks"
SET "payload" = "study_session_blocks"."payload" || jsonb_build_object(
  'longTask',
  jsonb_build_object(
    'kind', "goal_set_stops"."kind"::text,
    'lessons', (
      SELECT count(*)
      FROM "plans"
      JOIN "plan_items" ON "plan_items"."plan_id" = "plans"."id"
      WHERE "plans"."goal_id" = "goal_sets"."goal_id"
        AND "plan_items"."kind" = 'lesson'
        AND "plan_items"."status" = 'done'
        AND "plan_items"."completed_at" <= "study_session_blocks"."created_at"
    )
  )
)
FROM "goal_set_stops"
JOIN "goal_sets" ON "goal_sets"."id" = "goal_set_stops"."set_id"
WHERE "goal_set_stops"."block_id" = "study_session_blocks"."id"
  AND "goal_set_stops"."kind" IN ('mock', 'essay', 'test');

-- Story beats no release draws anymore. A saved story keeps the rest, which every release reads.
UPDATE "study_session_blocks"
SET "payload" = jsonb_set("payload", '{story,beats}', (
  SELECT COALESCE(jsonb_agg("beats"."beat" ORDER BY "beats"."position"), '[]')
  FROM jsonb_array_elements("payload" -> 'story' -> 'beats') WITH ORDINALITY AS "beats"("beat", "position")
  WHERE "beats"."beat" ->> 'kind' NOT IN ('setDone', 'chapter')
))
WHERE "payload" @> '{"story":{"beats":[{"kind":"setDone"}]}}'
   OR "payload" @> '{"story":{"beats":[{"kind":"chapter"}]}}';

UPDATE "learning_events"
SET "content_ids" = jsonb_set("content_ids", '{story,beats}', (
  SELECT COALESCE(jsonb_agg("beats"."beat" ORDER BY "beats"."position"), '[]')
  FROM jsonb_array_elements("content_ids" -> 'story' -> 'beats') WITH ORDINALITY AS "beats"("beat", "position")
  WHERE "beats"."beat" ->> 'kind' NOT IN ('setDone', 'chapter')
))
WHERE "content_ids" @> '{"story":{"beats":[{"kind":"setDone"}]}}'
   OR "content_ids" @> '{"story":{"beats":[{"kind":"chapter"}]}}';

-- A plan saved before stages is read through the path it becomes, worked out again on every read.
-- Saving that path is owed for every plan, a paused goal's included, and the daily sweep saves it.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "plans"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
ON CONFLICT ("user_id", "kind", "key") DO UPDATE SET "failed_at" = NULL;
