-- CreateEnum
CREATE TYPE "GoalSetKind" AS ENUM ('lessons', 'mock', 'essay', 'test');

-- CreateEnum
CREATE TYPE "GoalSetStopKind" AS ENUM ('lesson', 'practice', 'trickster', 'phase_event', 'mock', 'essay', 'test');

-- CreateEnum
CREATE TYPE "GoalSetStopStatus" AS ENUM ('todo', 'done', 'skipped', 'known');

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'refresh_path';

-- AlterTable
ALTER TABLE "goals" ALTER COLUMN "daily_minutes" DROP NOT NULL,
ALTER COLUMN "daily_minutes" SET DEFAULT 15;

-- AlterTable
ALTER TABLE "study_session_blocks" ADD COLUMN     "finished_on" DATE;

-- AlterTable
ALTER TABLE "study_sessions" ADD COLUMN     "review_claimed_at" TIMESTAMP(3),
ALTER COLUMN "status" DROP NOT NULL,
ALTER COLUMN "planned_minutes" DROP NOT NULL,
ALTER COLUMN "planned_minutes" SET DEFAULT 0,
ALTER COLUMN "missions" SET DEFAULT '{}';

-- CreateTable
CREATE TABLE "goal_sets" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "goal_id" UUID NOT NULL,
    "kind" "GoalSetKind" NOT NULL DEFAULT 'lessons',
    "number" INTEGER NOT NULL,
    "title" TEXT,
    "chapter_id" UUID,
    "skill_id" UUID,
    "phase" SMALLINT NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "goal_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_set_stops" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "set_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "kind" "GoalSetStopKind" NOT NULL,
    "status" "GoalSetStopStatus" NOT NULL DEFAULT 'todo',
    "key" TEXT NOT NULL,
    "plan_item_id" UUID,
    "lesson_id" UUID,
    "title_snapshot" TEXT,
    "minutes" SMALLINT,
    "block_id" UUID,
    "brain_power" INTEGER NOT NULL DEFAULT 0,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "goal_set_stops_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "goal_sets_goal_id_kind_number_key" ON "goal_sets"("goal_id", "kind", "number");

-- CreateIndex
CREATE UNIQUE INDEX "goal_sets_one_open" ON "goal_sets"("goal_id") WHERE (finished_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "goal_set_stops_block_id_key" ON "goal_set_stops"("block_id");

-- CreateIndex
CREATE UNIQUE INDEX "goal_set_stops_set_id_position_key" ON "goal_set_stops"("set_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "goal_set_stops_set_id_key_key" ON "goal_set_stops"("set_id", "key");

-- AddForeignKey
ALTER TABLE "goal_sets" ADD CONSTRAINT "goal_sets_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_set_stops" ADD CONSTRAINT "goal_set_stops_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "goal_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_set_stops" ADD CONSTRAINT "goal_set_stops_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "study_session_blocks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A block finished after midnight belongs to the day it was finished on, in its goal's zone, the
-- date its daily total already used. A zone Postgres doesn't know reads as UTC, as in the app.
UPDATE "study_session_blocks" AS "block"
SET "finished_on" =
  ("block"."completed_at" AT TIME ZONE 'UTC' AT TIME ZONE COALESCE("zone"."name", 'UTC'))::date
FROM "study_sessions" AS "session"
LEFT JOIN "goals" AS "goal" ON "goal"."id" = "session"."goal_id"
LEFT JOIN "pg_timezone_names" AS "zone" ON "zone"."name" = "goal"."timezone"
WHERE "session"."id" = "block"."session_id"
  AND "block"."status" = 'completed'
  AND "block"."completed_at" IS NOT NULL;
