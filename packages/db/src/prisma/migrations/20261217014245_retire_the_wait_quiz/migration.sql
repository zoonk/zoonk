-- DropForeignKey
ALTER TABLE "goals" DROP CONSTRAINT "goals_warm_up_id_fkey";

-- DropIndex
DROP INDEX "goals_warm_up_id_idx";
