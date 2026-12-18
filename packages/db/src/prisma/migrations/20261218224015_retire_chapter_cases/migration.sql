BEGIN;

CREATE TEMP TABLE retired_lessons ON COMMIT DROP AS
SELECT id FROM library_lessons
WHERE identity_key ~* '(^|:)challenge:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
FOR UPDATE;

UPDATE study_session_blocks SET status = 'skipped', updated_at = now()
WHERE kind = 'learn' AND status = 'active' AND lesson_id IN (SELECT id FROM retired_lessons);

DELETE FROM plan_items WHERE lesson_id IN (SELECT id FROM retired_lessons);
DELETE FROM content_fixes WHERE unit = 'lesson' AND unit_id IN (SELECT id FROM retired_lessons);
DELETE FROM lesson_activity_drafts WHERE lesson_id IN (SELECT id FROM retired_lessons);

-- Other lessons' places keep `challenges`: the release still serving requires it, and the new one
-- ignores it.
UPDATE learning_events SET place = NULL
WHERE kind = 'lesson' AND place IS NOT NULL
  AND content_ids ->> 'lessonId' IN (SELECT id::text FROM retired_lessons);

DELETE FROM saved_lessons WHERE lesson_id IN (SELECT id FROM retired_lessons);

UPDATE feedback SET context = context - 'contentKind' - 'contentId'
WHERE context ->> 'contentKind' = 'stepVariant';

-- Undo restores a whole path. Remove the same lessons from its snapshot and any requested repeats.
CREATE FUNCTION pg_temp.kept_items(items jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(jsonb_agg(item ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(items) WITH ORDINALITY AS entries(item, n)
  WHERE NOT EXISTS (SELECT FROM retired_lessons WHERE id::text = item ->> 'lessonId')
$$;

CREATE FUNCTION pg_temp.kept_settings(settings jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT (settings - 'team') ||
    CASE WHEN jsonb_typeof(settings -> 'lessonRedos') = 'array'
      THEN jsonb_build_object('lessonRedos', pg_temp.kept_items(settings -> 'lessonRedos'))
      ELSE '{}'::jsonb END ||
    CASE WHEN jsonb_typeof(settings -> 'chapterLessons') = 'array'
      THEN jsonb_build_object('chapterLessons', (
        SELECT coalesce(jsonb_agg(
          jsonb_set(choice, '{lessonIds}', (choice -> 'lessonIds') - ARRAY(SELECT id::text FROM retired_lessons))
          ORDER BY n), '[]'::jsonb)
        FROM jsonb_array_elements(settings -> 'chapterLessons') WITH ORDINALITY AS choices(choice, n)
      ))
      ELSE '{}'::jsonb END
$$;

UPDATE plans SET settings = pg_temp.kept_settings(settings)
WHERE settings ?| ARRAY['team', 'lessonRedos', 'chapterLessons'];

UPDATE plan_change_snapshots
SET plan = jsonb_set(jsonb_set(plan, '{items}', pg_temp.kept_items(plan -> 'items')),
                     '{state,settings}', pg_temp.kept_settings(plan #> '{state,settings}'))
WHERE jsonb_typeof(plan -> 'items') = 'array' AND jsonb_typeof(plan #> '{state,settings}') = 'object';

DROP FUNCTION pg_temp.kept_settings(jsonb);
DROP FUNCTION pg_temp.kept_items(jsonb);

DELETE FROM library_lessons WHERE id IN (SELECT id FROM retired_lessons);

COMMIT;
