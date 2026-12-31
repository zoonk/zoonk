-- A plan asks for written answers only close to its exam now. "Every 15 lessons" was the default, so
-- nothing says who chose it: an exam's plan takes the new default, and a learner can choose again. It
-- stays for one who put the written test among the subjects that come first.
UPDATE "plans"
SET "settings" = jsonb_set("plans"."settings", '{writtenCadence}', '"finalWeeks"')
FROM "goals"
WHERE "goals"."id" = "plans"."goal_id"
  AND "goals"."kind" = 'exam'
  AND "plans"."settings" ->> 'writtenCadence' = 'weekly'
  AND NOT EXISTS (
    SELECT FROM jsonb_array_elements("plans"."graph" -> 'skills') AS "skill"
    WHERE "skill" -> 'outcome' = 'true'::jsonb
      AND "plans"."settings" -> 'focusAreas' ? ("skill" ->> 'area')
  );

-- An exam's outcome topics have no lessons now, and a subject asked in questions had all of its own
-- marked when its name holds a written test's words ("Registro e Redação"). Those are taught.
CREATE FUNCTION pg_temp.keep_subjects_taught("graph" jsonb, "structure" jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  WITH "listed" AS (
    SELECT "skill", "position"
    FROM jsonb_array_elements("graph" -> 'skills') WITH ORDINALITY AS "item"("skill", "position")
  ), "mistaken" AS (
    SELECT "subject" ->> 'name' AS "area"
    FROM jsonb_array_elements("structure" -> 'subjects') AS "subject"
    WHERE ("subject" ->> 'questions')::numeric > 0
      AND "subject" ->> 'name' !~* '^\s*((prova|parte|quest(ão|ões))\s+)?(escrita\s+)?(discursivas?|dissertativas?|redação|peças? técnicas?|essay)\s*($|\(|/|-|–|e\s)'
      AND NOT EXISTS (
        SELECT FROM "listed"
        WHERE "skill" ->> 'area' = "subject" ->> 'name'
          AND "skill" -> 'outcome' IS DISTINCT FROM 'true'::jsonb
      )
  )
  SELECT jsonb_set("graph", '{skills}', jsonb_agg(
    CASE WHEN "skill" ->> 'area' IN (SELECT "area" FROM "mistaken") THEN "skill" - 'outcome' ELSE "skill" END
    ORDER BY "position"
  ))
  FROM "listed"
$$;

UPDATE "plans"
SET "graph" = pg_temp.keep_subjects_taught("plans"."graph", "exam_blueprints"."structure")
FROM "goals"
JOIN "exam_blueprints" ON "exam_blueprints"."id" = "goals"."exam_blueprint_id"
WHERE "goals"."id" = "plans"."goal_id"
  AND "goals"."kind" = 'exam'
  AND "plans"."graph" -> 'skills' @> '[{"outcome": true}]'
  AND "plans"."graph" IS DISTINCT FROM pg_temp.keep_subjects_taught("plans"."graph", "exam_blueprints"."structure");

UPDATE "localized_exam_skill_graphs"
SET "graph" = pg_temp.keep_subjects_taught("localized_exam_skill_graphs"."graph", "exam_blueprints"."structure")
FROM "exam_blueprints"
WHERE "exam_blueprints"."id" = "localized_exam_skill_graphs"."exam_blueprint_id"
  AND "localized_exam_skill_graphs"."graph" -> 'skills' @> '[{"outcome": true}]'
  AND "localized_exam_skill_graphs"."graph" IS DISTINCT FROM pg_temp.keep_subjects_taught("localized_exam_skill_graphs"."graph", "exam_blueprints"."structure");
