-- Lessons completed now counts everything a learner finished, reviews, replays, practice and calls
-- included. The two completion counters already held those, one per finished activity.
UPDATE "daily_progress"
SET "lessons_completed" = "static_completed" + "interactive_completed"
WHERE "static_completed" + "interactive_completed" > "lessons_completed";
