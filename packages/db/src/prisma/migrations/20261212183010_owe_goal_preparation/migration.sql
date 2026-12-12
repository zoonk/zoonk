-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'prepare_goal';

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "source_plan_id" UUID;
