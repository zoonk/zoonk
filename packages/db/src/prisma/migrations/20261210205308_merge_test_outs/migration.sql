-- CreateTable
CREATE TABLE "test_outs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "chapter_id" UUID,
    "level" "CefrLevel",
    "questions" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "test_outs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_outs_goal_id_finished_at_idx" ON "test_outs"("goal_id", "finished_at");

-- CreateIndex
CREATE INDEX "test_outs_user_id_idx" ON "test_outs"("user_id");

-- AddForeignKey
ALTER TABLE "test_outs" ADD CONSTRAINT "test_outs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_outs" ADD CONSTRAINT "test_outs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A language level's test-out kept its sitting in the goal's details. An open one with questions
-- moves to its own row under the same id, so its saved answers (attempts whose focus_test_id is
-- that id) still count when the learner goes on; one still waiting for its questions or already
-- finished has nothing left to read and is dropped.
INSERT INTO "test_outs" ("id", "user_id", "goal_id", "level", "questions")
SELECT
  ("goal"."details"->'levelTest'->'testOut'->>'id')::uuid,
  "goal"."user_id",
  "goal"."id",
  ("goal"."details"->'levelTest'->'testOut'->>'level')::"CefrLevel",
  (
    SELECT jsonb_agg(jsonb_build_object('id', "question"->'id', 'skillId', "question"->'skillId'))
    FROM jsonb_array_elements("goal"."details"->'levelTest'->'testOut'->'questions') AS "question"
  )
FROM "goals" AS "goal"
WHERE jsonb_typeof("goal"."details"->'levelTest'->'testOut') = 'object'
  AND NOT ("goal"."details"->'levelTest'->'testOut' ? 'result')
  AND jsonb_array_length(COALESCE("goal"."details"->'levelTest'->'testOut'->'questions', '[]')) > 0;

UPDATE "goals"
SET "details" = "details" #- '{levelTest,testOut}'
WHERE jsonb_typeof("details"->'levelTest'->'testOut') = 'object';

-- Writing a level's test-out questions is no longer owed work: the test's start runs it.
DELETE FROM "follow_ups" WHERE "kind" = 'prepare_level_test_out';
