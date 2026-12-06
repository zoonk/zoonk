-- CreateEnum
CREATE TYPE "ContentAudience" AS ENUM ('practitioner');

-- CreateEnum
CREATE TYPE "GoalAudienceChoice" AS ENUM ('general', 'practitioner');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "audience" "ContentAudience";

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "audience" "ContentAudience",
ADD COLUMN     "audience_choice" "GoalAudienceChoice",
ADD COLUMN     "audience_evidence_hash" TEXT,
ADD COLUMN     "audience_judged_at" TIMESTAMP(3),
ADD COLUMN     "audience_judged_practitioner" BOOLEAN,
ADD COLUMN     "subject_is_discipline" BOOLEAN;

-- AlterTable
ALTER TABLE "skills" ADD COLUMN     "audience" "ContentAudience";
