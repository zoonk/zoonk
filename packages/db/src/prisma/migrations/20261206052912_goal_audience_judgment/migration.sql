-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'judge_goal_audience';

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "audience_build_started_at" TIMESTAMP(3),
ADD COLUMN     "audience_claim_id" UUID,
ADD COLUMN     "audience_wait_until" TIMESTAMP(3);
