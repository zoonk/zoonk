-- The app no longer suggests a study time: those insights say nothing, like a check that found nothing.
UPDATE "memory_insights" SET "kind" = NULL, "message" = NULL, "payload" = '{}' WHERE "kind" = 'schedule_idea';
