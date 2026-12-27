-- An owner-approved, one-time exception to never rewriting stored lessons: a lesson is now taught on
-- one drawing made for it, or on a real tool when using it is the skill, and 22 tools are gone. Every
-- written or planned lesson is planned and written again the next time somebody opens it. These keep
-- theirs: languages, a company's lessons unless one uses a removed tool, and what code or an instant
-- explanation wrote, whose plan has no screens. A lesson a run is planning or writing is left alone,
-- so a learner waiting on it isn't interrupted, and a set-aside lesson stays aside.
CREATE FUNCTION pg_temp.names_deleted_tool(stored jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_path_exists(stored, '$.** ? (@.template like_regex "^(areaModel|argumentBuilder|balance|beforeAfter|board|causeEffectChain|combinationGrid|distributionExplorer|fillTable|geometryBoard|guessReveal|labeledDiagram|lineCrossing|markText|moleculeBuilder|numberLine|randomSimulation|scene|sheet|sourceComparison|stepSolver|unitCircle)$" || @.activityTemplate like_regex "^(areaModel|argumentBuilder|balance|beforeAfter|board|causeEffectChain|combinationGrid|distributionExplorer|fillTable|geometryBoard|guessReveal|labeledDiagram|lineCrossing|markText|moleculeBuilder|numberLine|randomSimulation|scene|sheet|sourceComparison|stepSolver|unitCircle)$")')
$$;

WITH "replanned" AS (
  SELECT "id"
  FROM "library_lessons"
  WHERE "target_language" IS NULL
    AND (
      "organization_id" IS NULL
      OR EXISTS (
        SELECT 1
        FROM "library_steps"
        WHERE "library_steps"."lesson_id" = "library_lessons"."id"
          AND "retired_at" IS NULL
          AND pg_temp.names_deleted_tool("content")
      )
    )
    AND "set_aside_at" IS NULL
    AND "spec" ? 'screens'
    AND NOT "spec" ? 'brief'
    AND "spec_status" = 'completed'
    AND "content_status" <> 'running'
),
"retired" AS (
  UPDATE "library_steps"
  SET "retired_at" = CURRENT_TIMESTAMP
  WHERE "lesson_id" IN (SELECT "id" FROM "replanned") AND "retired_at" IS NULL
)
UPDATE "library_lessons"
SET
  "spec_status" = 'pending',
  "spec_run_id" = NULL,
  "content_status" = 'pending',
  "content_run_id" = NULL,
  "held_back_drafts" = '[]',
  "staged_summary" = NULL,
  "updated_at" = CURRENT_TIMESTAMP
WHERE "id" IN (SELECT "id" FROM "replanned");

-- Whatever still names one of the 22 tools can't be read anymore. Somebody halfway through a lesson
-- goes on without that one screen, and a mistake made on one leaves the notebook. An explanation only
-- loses the board inside it.
DELETE FROM "mistakes" WHERE pg_temp.names_deleted_tool("snapshot");
UPDATE "library_steps"
SET "content" = "content" - 'explore'
WHERE "kind" = 'explanation' AND pg_temp.names_deleted_tool("content" -> 'explore');
DELETE FROM "library_steps" WHERE pg_temp.names_deleted_tool("content");
DELETE FROM "lesson_activity_drafts" WHERE pg_temp.names_deleted_tool("draft");
UPDATE "content_fixes"
SET
  "status" = 'stale',
  "stale_reason" = 'The lesson is written again without this tool.',
  "updated_at" = CURRENT_TIMESTAMP
WHERE "status" IN ('proposed', 'approved') AND pg_temp.names_deleted_tool("changes");

-- An answer half made on one of them would take the learner's whole place in the lesson with it.
UPDATE "learning_events"
SET "place" = "place" #- '{draft}' #- '{retry,draft}'
WHERE "place" #>> '{draft,answer,kind}' IN ('scene', 'curveShift', 'grid', 'molecule')
  OR "place" #>> '{retry,draft,answer,kind}' IN ('scene', 'curveShift', 'grid', 'molecule')
  OR "place" #> '{draft,answer}' ? 'operations'
  OR "place" #> '{retry,draft,answer}' ? 'operations';

DROP FUNCTION pg_temp.names_deleted_tool(jsonb);
