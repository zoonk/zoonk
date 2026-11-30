-- AlterTable
ALTER TABLE "lesson_activity_drafts" DROP COLUMN "claim_expires_at";

-- While v2.6.2 deployed, the release before it still added replays and reviews to the old counters
-- only. Their sum has matched lessons completed since, so the gap is exactly what it missed.
UPDATE "daily_progress"
SET "lessons_completed" = "static_completed" + "interactive_completed"
WHERE "static_completed" + "interactive_completed" > "lessons_completed";
