-- An exam's outcome topics have no lessons now. Until this release, every topic of a subject whose
-- name or part held a written test's words was marked as one ("Registro e Redação"), so a subject
-- that isn't a written test loses the mark.
-- The names `isWrittenTestName` takes for one:
CREATE FUNCTION pg_temp.is_written_test("name" text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $function$
  SELECT btrim("name") ~* format(
    '^%1$s(\s*(\(|e\s+|/\s*|[-–]\s*)%1$s\)?)?(\s*\(P\d+\))?$',
    '((prova|parte|quest([aãÃ]o|[oõÕ]es))\s+)?(escrita\s+)?(discursivas?|dissertativas?|reda[cçÇ][aãÃ]o|pe[cçÇ]as? t[eéÉ]cnicas?|essay)'
  )
$function$;

CREATE FUNCTION pg_temp.keep_subjects_taught("graph" jsonb, "structure" jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $function$
  WITH "mistaken" AS (
    SELECT "subject" ->> 'name' AS "area"
    FROM jsonb_path_query("structure", '$.subjects[*]') AS "subject"
    WHERE concat_ws(' ', "subject" ->> 'name', "subject" ->> 'group') ~* 'discursiv|reda[cçÇ][aãÃ]o|pe[cçÇ]a t[eéÉ]cnica'
      AND NOT pg_temp.is_written_test("subject" ->> 'name')
      AND NOT (
        jsonb_array_length("subject" -> 'topics') <= 1
        AND pg_temp.is_written_test(coalesce("subject" ->> 'group', ''))
      )
  )
  SELECT jsonb_set("graph", '{skills}', (
    SELECT jsonb_agg(
      CASE WHEN "skill" ->> 'area' IN (SELECT "area" FROM "mistaken") THEN "skill" - 'outcome' ELSE "skill" END
      ORDER BY "position"
    )
    FROM jsonb_path_query("graph", '$.skills[*]') WITH ORDINALITY AS "item"("skill", "position")
  ))
$function$;

UPDATE "plans"
SET "graph" = pg_temp.keep_subjects_taught("plans"."graph", "exam_blueprints"."structure")
FROM "goals"
JOIN "exam_blueprints" ON "exam_blueprints"."id" = "goals"."exam_blueprint_id"
WHERE "goals"."id" = "plans"."goal_id"
  AND "goals"."kind" = 'exam'
  AND "plans"."graph" @> '{"skills": [{"outcome": true}]}'
  AND "plans"."graph" IS DISTINCT FROM pg_temp.keep_subjects_taught("plans"."graph", "exam_blueprints"."structure");

UPDATE "localized_exam_skill_graphs"
SET "graph" = pg_temp.keep_subjects_taught("localized_exam_skill_graphs"."graph", "exam_blueprints"."structure")
FROM "exam_blueprints"
WHERE "exam_blueprints"."id" = "localized_exam_skill_graphs"."exam_blueprint_id"
  AND "localized_exam_skill_graphs"."graph" @> '{"skills": [{"outcome": true}]}'
  AND "localized_exam_skill_graphs"."graph" IS DISTINCT FROM pg_temp.keep_subjects_taught("localized_exam_skill_graphs"."graph", "exam_blueprints"."structure");

-- What an open Undo restores.
UPDATE "plan_change_snapshots"
SET "plan" = jsonb_set("plan_change_snapshots"."plan", '{state,graph}', pg_temp.keep_subjects_taught("plan_change_snapshots"."plan" #> '{state,graph}', "exam_blueprints"."structure"))
FROM "plan_changes"
JOIN "plans" ON "plans"."id" = "plan_changes"."plan_id"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
JOIN "exam_blueprints" ON "exam_blueprints"."id" = "goals"."exam_blueprint_id"
WHERE "plan_changes"."id" = "plan_change_snapshots"."change_id"
  AND "goals"."kind" = 'exam'
  AND "plan_change_snapshots"."plan" @> '{"state": {"graph": {"skills": [{"outcome": true}]}}}';

-- A plan now keeps when it asks for written answers only once the learner chose it. "Every 15 lessons"
-- was every plan's default, so the choices are the other two, and it for a learner who put the
-- written test among the subjects that come first. Anyone can choose again.
CREATE FUNCTION pg_temp.keep_writing_choice("settings" jsonb, "graph" jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE
    WHEN "settings" ->> 'writtenCadence' IN ('biweekly', 'finalWeeks')
      OR (
        "settings" ->> 'writtenCadence' = 'weekly'
        AND EXISTS (
          SELECT FROM jsonb_path_query("graph", '$.skills[*] ? (@.outcome == true)') AS "skill"
          WHERE "settings" -> 'focusAreas' ? ("skill" ->> 'area')
        )
      )
    THEN jsonb_set("settings", '{writtenCadenceChoice}', "settings" -> 'writtenCadence')
    ELSE "settings"
  END
$function$;

UPDATE "plans"
SET "settings" = pg_temp.keep_writing_choice("plans"."settings", "plans"."graph")
FROM "goals"
WHERE "goals"."id" = "plans"."goal_id"
  AND "goals"."kind" = 'exam'
  AND "plans"."settings" IS DISTINCT FROM pg_temp.keep_writing_choice("plans"."settings", "plans"."graph");

-- What an open Undo restores.
UPDATE "plan_change_snapshots"
SET "plan" = jsonb_set("plan_change_snapshots"."plan", '{state,settings}', pg_temp.keep_writing_choice("plan_change_snapshots"."plan" #> '{state,settings}', "plan_change_snapshots"."plan" #> '{state,graph}'))
FROM "plan_changes"
JOIN "plans" ON "plans"."id" = "plan_changes"."plan_id"
JOIN "goals" ON "goals"."id" = "plans"."goal_id"
WHERE "plan_changes"."id" = "plan_change_snapshots"."change_id"
  AND "goals"."kind" = 'exam'
  AND "plan_change_snapshots"."plan" #> '{state,settings}' IS DISTINCT FROM pg_temp.keep_writing_choice("plan_change_snapshots"."plan" #> '{state,settings}', "plan_change_snapshots"."plan" #> '{state,graph}');
