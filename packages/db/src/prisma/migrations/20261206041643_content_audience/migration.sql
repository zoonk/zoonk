-- CreateEnum
CREATE TYPE "ContentAudience" AS ENUM ('practitioner');

-- CreateEnum
CREATE TYPE "GoalAudienceChoice" AS ENUM ('general', 'practitioner');

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'judge_goal_audience';

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "audience" "ContentAudience";

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "audience" "ContentAudience",
ADD COLUMN     "audience_build_started_at" TIMESTAMP(3),
ADD COLUMN     "audience_choice" "GoalAudienceChoice",
ADD COLUMN     "audience_claim_id" TEXT,
ADD COLUMN     "audience_evidence_hash" TEXT,
ADD COLUMN     "audience_judged_practitioner" BOOLEAN,
ADD COLUMN     "audience_wait_released_at" TIMESTAMP(3),
ADD COLUMN     "audience_wait_until" TIMESTAMP(3),
ADD COLUMN     "subject_is_discipline" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "goals" ALTER COLUMN "subject_is_discipline" DROP DEFAULT;

-- AlterTable
ALTER TABLE "skills" ADD COLUMN     "audience" "ContentAudience";
