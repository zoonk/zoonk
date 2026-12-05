-- A lesson's plan names what it teaches. Before this release a lesson the planner split kept its
-- outline's broader title. Staff content fixes correct public lessons; private ones belong to one
-- learner, so they take their plan's title and description here, and so do their plan items to do.
WITH renamed AS (
  UPDATE library_lessons
  SET title = spec->>'title',
    description = COALESCE(spec->>'description', description),
    normalized_title = btrim(regexp_replace(
      lower(normalize(regexp_replace(normalize(spec->>'title', NFD), '[̀-ͯ]', '', 'g'), NFC)),
      '\s+', ' ', 'g'
    )),
    updated_at = now()
  WHERE visibility = 'private'
    AND spec_status = 'completed'
    AND jsonb_typeof(spec->'title') = 'string'
    AND btrim(spec->>'title') <> ''
    AND spec->>'title' <> title
  RETURNING id, title
)
UPDATE plan_items
SET title_snapshot = renamed.title,
  updated_at = now()
FROM renamed
WHERE plan_items.lesson_id = renamed.id AND plan_items.status = 'todo';
