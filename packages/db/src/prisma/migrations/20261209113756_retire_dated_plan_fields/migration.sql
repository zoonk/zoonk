-- AlterTable
ALTER TABLE "goals" ALTER COLUMN "daily_minutes" DROP NOT NULL;

-- AlterTable
ALTER TABLE "study_sessions" ALTER COLUMN "status" DROP NOT NULL,
ALTER COLUMN "planned_minutes" DROP NOT NULL;
