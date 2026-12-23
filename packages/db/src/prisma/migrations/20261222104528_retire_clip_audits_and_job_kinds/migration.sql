-- DropIndex
DROP INDEX "staff_jobs_kind_created_at_idx";

-- DropIndex
DROP INDEX "staff_jobs_kind_ended_at_idx";

-- AlterTable
ALTER TABLE "staff_jobs" ALTER COLUMN "kind" SET DEFAULT 'lesson_activities';
