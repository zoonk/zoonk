-- One round trip. A learner's write locks its plans first and then reaches these tables in either
-- order, so holding the plans keeps the release still running from deadlocking with this.
LOCK TABLE "plans" IN EXCLUSIVE MODE;
LOCK TABLE "attempts" IN ACCESS EXCLUSIVE MODE;
LOCK TABLE "learning_events" IN ACCESS EXCLUSIVE MODE;
LOCK TABLE "daily_progress" IN ACCESS EXCLUSIVE MODE;
DROP INDEX "daily_progress_user_id_day_of_week_idx";
DROP INDEX "learning_events_user_id_hour_idx";
ALTER TABLE "attempts" ALTER COLUMN "weekday" DROP NOT NULL;
ALTER TABLE "learning_events" ALTER COLUMN "weekday" DROP NOT NULL;
