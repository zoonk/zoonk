/*
  Warnings:

  - You are about to drop the column `phase` on the `plan_items` table. All the data in the column will be lost.
  - You are about to drop the column `phases` on the `plans` table. All the data in the column will be lost.
  - You are about to drop the `goal_set_stops` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `goal_sets` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterTable
ALTER TABLE "plan_items" DROP COLUMN "phase";

-- AlterTable
ALTER TABLE "plans" DROP COLUMN "phases";

-- DropTable
DROP TABLE "goal_set_stops";

-- DropTable
DROP TABLE "goal_sets";

-- DropEnum
DROP TYPE "GoalSetKind";

-- DropEnum
DROP TYPE "GoalSetStopKind";

-- DropEnum
DROP TYPE "GoalSetStopStatus";
