-- Some outlines listed each chapter's closing scene among its lessons too, so the chapter would
-- teach it twice. The copies leave their chapters and topics, and with them every plan but one
-- whose learner opened it.
WITH copies AS (
  SELECT listed.chapter_id, listed.lesson_id
  FROM library_lessons scene
  JOIN chapter_lessons closing ON closing.lesson_id = scene.id
  JOIN chapter_lessons listed ON listed.chapter_id = closing.chapter_id
  JOIN library_lessons copy ON copy.id = listed.lesson_id
  WHERE starts_with(scene.identity_key, 'scene:')
    AND copy.identity_key !~ '^(scene|alphabet):'
    AND lower(copy.title) = lower(scene.title) AND copy.can_do = scene.can_do
), unlisted AS (
  DELETE FROM chapter_lessons USING copies
  WHERE chapter_lessons.chapter_id = copies.chapter_id
    AND chapter_lessons.lesson_id = copies.lesson_id
)
DELETE FROM lesson_skills USING copies WHERE lesson_skills.lesson_id = copies.lesson_id;

-- A language plan now holds each of its chapters whole and in order. Laying out each active one
-- again is owed, and the daily sweep saves it. Lessons a learner finished or started stay.
INSERT INTO "follow_ups" ("user_id", "kind", "key", "input")
SELECT "goals"."user_id", 'refresh_path', "goals"."id"::text, jsonb_build_object('goalId', "goals"."id")
FROM "goals"
JOIN "plans" ON "plans"."goal_id" = "goals"."id"
WHERE "goals"."kind" = 'language'
  AND "goals"."status" = 'active'
ON CONFLICT ("user_id", "kind", "key") DO UPDATE
SET "failed_at" = NULL, "requested_at" = now(), "revision" = "follow_ups"."revision" + 1;
