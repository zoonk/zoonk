-- Pictures drawn before branches ran clockwise and the picture carried the brand's mark are drawn
-- again: each map owes a redraw, which the daily sweep starts, and shows its outline until the new
-- picture is stored. The public pages' example maps keep theirs, which are files Main serves.
UPDATE "chapter_mind_maps"
SET
  "redraw_owed_at" = CURRENT_TIMESTAMP,
  "redraw_attempts" = 0,
  "run_id" = NULL,
  "image_url" = NULL,
  "thumbnail_url" = NULL,
  "image_width" = NULL,
  "image_height" = NULL,
  "image_model" = NULL,
  "image_checked_at" = NULL
WHERE "status" = 'completed' AND "image_url" IS NOT NULL;

UPDATE "mind_maps"
SET
  "redraw_owed_at" = CURRENT_TIMESTAMP,
  "redraw_attempts" = 0,
  "run_id" = NULL,
  "image_url" = NULL,
  "thumbnail_url" = NULL,
  "image_width" = NULL,
  "image_height" = NULL,
  "image_model" = NULL,
  "image_checked_at" = NULL
WHERE
  "status" = 'completed'
  AND "image_url" IS NOT NULL
  AND "prompt_version" IS DISTINCT FROM 'example';
