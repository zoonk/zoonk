-- A goal's answers to onboarding's questions live on the card it started from, where every call that
-- plans the goal reads them. The answers a goal kept in its own details move to its card; a card
-- several goals started from takes the first answered goal's. Skipped questions had no answer.
WITH "answered" AS (
  SELECT
    "goal"."onboarding_draft_id" AS "draft_id",
    "goal"."onboarding_place" AS "place",
    "goal"."created_at",
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'answer', btrim("items"."item" ->> 'answer'),
          'choices', '[]'::jsonb,
          'question', "items"."item" ->> 'question'
        )
        ORDER BY "items"."position"
      )
      FROM jsonb_array_elements("goal"."details" -> 'followUps') WITH ORDINALITY AS "items"("item", "position")
      WHERE jsonb_typeof("items"."item" -> 'question') = 'string'
        AND jsonb_typeof("items"."item" -> 'answer') = 'string'
        AND btrim("items"."item" ->> 'answer') <> ''
    ) AS "clarifications"
  FROM "goals" AS "goal"
  WHERE "goal"."onboarding_draft_id" IS NOT NULL
    AND jsonb_typeof("goal"."details" -> 'followUps') = 'array'
),
"first" AS (
  SELECT DISTINCT ON ("draft_id") "draft_id", "clarifications"
  FROM "answered"
  WHERE "clarifications" IS NOT NULL
  ORDER BY "draft_id", "place" NULLS LAST, "created_at"
)
UPDATE "onboarding_drafts" AS "draft"
SET "clarifications" = "first"."clarifications"
FROM "first"
WHERE "draft"."id" = "first"."draft_id"
  AND "draft"."clarifications" = '[]'::jsonb;

UPDATE "goals" SET "details" = "details" - 'followUps' WHERE "details" ? 'followUps';
