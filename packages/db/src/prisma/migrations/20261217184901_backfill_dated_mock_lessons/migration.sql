-- A dated mock's sitting was counted by the sets studied before it; mock spacing counts lessons now,
-- the ones the learner had finished when the sitting's block was made.
UPDATE "plans"
SET "settings" = jsonb_set("settings", '{mocks,turns}', (
  SELECT jsonb_agg(
    CASE
      WHEN "turns"."turn" ? 'afterSets' AND "turns"."turn" ? 'blockId' THEN
        ("turns"."turn" - 'afterSets') || jsonb_build_object('afterLessons', (
          SELECT count(*)
          FROM "plan_items"
          JOIN "study_session_blocks" ON "study_session_blocks"."id"::text = "turns"."turn" ->> 'blockId'
          WHERE "plan_items"."plan_id" = "plans"."id"
            AND "plan_items"."kind" = 'lesson'
            AND "plan_items"."status" = 'done'
            AND "plan_items"."completed_at" <= "study_session_blocks"."created_at"
        ))
      ELSE "turns"."turn" - 'afterSets'
    END
    ORDER BY "turns"."position"
  )
  FROM jsonb_array_elements("settings" -> 'mocks' -> 'turns') WITH ORDINALITY AS "turns"("turn", "position")
))
WHERE jsonb_path_exists("settings", '$.mocks.turns[*].afterSets');
