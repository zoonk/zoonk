-- DropIndex
DROP INDEX "daily_progress_user_id_day_of_week_idx";

-- DropIndex
DROP INDEX "learning_events_user_id_hour_idx";

-- AlterTable
ALTER TABLE "attempts" ALTER COLUMN "weekday" DROP NOT NULL;

-- AlterTable
ALTER TABLE "learning_events" ALTER COLUMN "weekday" DROP NOT NULL;
