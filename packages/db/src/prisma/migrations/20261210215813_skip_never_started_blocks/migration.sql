-- The plan no longer lays out blocks ahead of their start. None of the blocks the earlier plan laid
-- out was started, and a day's record already passed them over, so they end as skipped.
UPDATE "study_session_blocks"
SET "status" = 'skipped'
WHERE "status" = 'pending';
