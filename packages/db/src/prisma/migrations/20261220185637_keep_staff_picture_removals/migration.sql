-- A picture staff took off before redraws were counted stays off: give its screen no redraws left,
-- as a staff detach does from now on (PICTURE_REDRAWS in core's removed-pictures.ts).
UPDATE "library_steps" AS step
SET "picture_redraws" = 2
FROM "content_fixes" AS fix,
  jsonb_array_elements(
    CASE WHEN jsonb_typeof(fix."changes") = 'array' THEN fix."changes" ELSE '[]'::jsonb END
  ) AS change
WHERE fix."status" = 'applied'
  AND change->>'model' = 'Step'
  AND change->>'op' = 'detachPicture'
  AND step."id" = (change->>'id')::uuid
  AND step."media_asset_id" IS NULL
  AND step."picture_removed_at" IS NOT NULL;
