-- A plan keeps this week's items as saved, so a lesson still to do shows the title its lesson has
-- now. Staff fixes renamed lessons without retitling these items before this release.
UPDATE plan_items
SET title_snapshot = library_lessons.title,
  updated_at = now()
FROM library_lessons
WHERE plan_items.lesson_id = library_lessons.id
  AND plan_items.kind = 'lesson'
  AND plan_items.status = 'todo'
  AND plan_items.title_snapshot <> library_lessons.title;
