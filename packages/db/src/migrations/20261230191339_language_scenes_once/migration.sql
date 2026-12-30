-- One model answer listed each chapter's closing scene among its lessons too, so the chapter would
-- teach it twice, under one title. The copies nobody opened go, and a plan that held one holds the
-- scene instead.
CREATE TEMP TABLE scene_copies ON COMMIT DROP AS
SELECT DISTINCT ON (copy.id) copy.id AS copy_id, scene.id AS scene_id
FROM chapter_lessons listed
JOIN library_lessons copy ON copy.id = listed.lesson_id
JOIN chapter_lessons closing ON closing.chapter_id = listed.chapter_id
JOIN library_lessons scene
  ON scene.id = closing.lesson_id AND starts_with(scene.identity_key, 'scene:')
WHERE copy.owner_id IS NULL AND copy.organization_id IS NULL
  AND copy.content_status <> 'running'
  AND copy.identity_key !~ '^(scene|alphabet):'
  AND lower(copy.title) = lower(scene.title) AND copy.can_do = scene.can_do
  AND NOT EXISTS (
    SELECT FROM chapter_lessons other
    WHERE other.lesson_id = copy.id AND other.chapter_id <> listed.chapter_id
  )
  AND NOT EXISTS (SELECT FROM plan_items WHERE lesson_id = copy.id AND status = 'done')
  AND NOT EXISTS (SELECT FROM study_session_blocks WHERE lesson_id = copy.id)
  AND NOT EXISTS (
    SELECT FROM library_steps step JOIN attempts answer ON answer.step_id = step.id
    WHERE step.lesson_id = copy.id
  );

UPDATE plan_items item SET lesson_id = scene_copies.scene_id
FROM scene_copies
WHERE item.lesson_id = scene_copies.copy_id AND NOT EXISTS (
  SELECT FROM plan_items own
  WHERE own.plan_id = item.plan_id AND own.lesson_id = scene_copies.scene_id
);

DELETE FROM plan_items USING scene_copies WHERE plan_items.lesson_id = scene_copies.copy_id;

DELETE FROM library_lessons USING scene_copies WHERE library_lessons.id = scene_copies.copy_id;

-- A language plan now holds each of its chapters whole and together. Laying out each active one
-- again is owed, and the daily sweep saves it. Lessons a learner finished or started stay.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "goals"
JOIN "plans" ON "plans"."goal_id" = "goals"."id"
WHERE "goals"."kind" = 'language'
  AND "goals"."status" = 'active'
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
