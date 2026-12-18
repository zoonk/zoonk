-- AlterEnum
ALTER TYPE "LibraryStepKind" ADD VALUE 'simulation';

-- CreateTable
CREATE TABLE "exploration_inputs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "values" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exploration_inputs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "situation_worlds" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "world_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "values" JSONB NOT NULL DEFAULT '{}',
    "pending" JSONB NOT NULL DEFAULT '[]',
    "decisions" JSONB NOT NULL DEFAULT '[]',
    "rules" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "situation_worlds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exploration_inputs_user_id_idx" ON "exploration_inputs"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "exploration_inputs_goal_id_step_id_key" ON "exploration_inputs"("goal_id", "step_id");

-- CreateIndex
CREATE INDEX "situation_worlds_user_id_idx" ON "situation_worlds"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "situation_worlds_goal_id_world_id_key" ON "situation_worlds"("goal_id", "world_id");

-- AddForeignKey
ALTER TABLE "exploration_inputs" ADD CONSTRAINT "exploration_inputs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "situation_worlds" ADD CONSTRAINT "situation_worlds_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
