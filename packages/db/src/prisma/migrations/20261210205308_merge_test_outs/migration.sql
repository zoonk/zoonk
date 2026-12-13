ALTER TYPE "FollowUpKind" ADD VALUE 'settle_test_out_plans';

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
-- is copied to its own row under the same id so its saved answers still count. The running release
-- continues to read the original details and preparation follow-ups during deploy.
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
