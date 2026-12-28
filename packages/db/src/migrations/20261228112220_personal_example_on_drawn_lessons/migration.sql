-- Lessons taught on one drawing or on a tool left no room for an example from the learner's own life.
-- Their "what it's for", always the second screen, gets it, with the words the lesson opens with.
UPDATE "library_steps" AS "uses"
SET "content" = "uses"."content" || jsonb_build_object(
  'exampleLineSlot',
  jsonb_build_object('idea', "opening"."content" ->> 'text')
)
FROM "library_steps" AS "opening"
WHERE "uses"."kind" = 'explanation'
  AND "uses"."position" = 1
  AND "uses"."content" #>> '{drawn,kind}' = 'uses'
  AND NOT "uses"."content" ? 'exampleLineSlot'
  AND "opening"."lesson_id" = "uses"."lesson_id"
  AND "opening"."version" = "uses"."version"
  AND "opening"."position" = 0
  AND "opening"."content" #>> '{drawn,kind}' = 'pictures'
  AND "opening"."content" ->> 'text' <> '';
