-- CreateTable
CREATE TABLE "learner_call_scenarios" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "scenario_id" UUID NOT NULL,
    "situation" TEXT NOT NULL,
    "level" VARCHAR(3) NOT NULL,
    "target_region" VARCHAR(2),
    "content" JSONB,
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_call_scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learner_call_scenarios_goal_id_created_at_idx" ON "learner_call_scenarios"("goal_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "learner_call_scenarios_user_id_goal_id_scenario_id_key" ON "learner_call_scenarios"("user_id", "goal_id", "scenario_id");

-- AddForeignKey
ALTER TABLE "learner_call_scenarios" ADD CONSTRAINT "learner_call_scenarios_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_call_scenarios" ADD CONSTRAINT "learner_call_scenarios_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
