-- An owner-approved, one-time exception to never rewriting stored lessons: a lesson is now taught on
-- one drawing made for it, or on a real tool when using it is the skill, and 22 tools are gone. Every
-- written or planned lesson is planned and written again the next time somebody opens it. These keep
-- theirs: languages, a company's lessons, and what code or an instant explanation wrote, whose plan
-- has no screens. A lesson a run is planning or writing is left alone, so a learner waiting on it
-- isn't interrupted, and a set-aside lesson stays aside.
WITH "replanned" AS (
  SELECT "id"
  FROM "library_lessons"
  WHERE "target_language" IS NULL
    AND "organization_id" IS NULL
    AND "set_aside_at" IS NULL
    AND "spec" ? 'screens'
    AND NOT "spec" ? 'drawn'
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
-- goes on without that one screen, and a mistake made on one leaves the notebook.
CREATE FUNCTION pg_temp.names_deleted_tool(stored jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_path_exists(stored, '$.** ? (@.template like_regex "^(areaModel|argumentBuilder|balance|beforeAfter|board|causeEffectChain|combinationGrid|distributionExplorer|fillTable|geometryBoard|guessReveal|labeledDiagram|lineCrossing|markText|moleculeBuilder|numberLine|randomSimulation|scene|sheet|sourceComparison|stepSolver|unitCircle)$" || @.activityTemplate like_regex "^(areaModel|argumentBuilder|balance|beforeAfter|board|causeEffectChain|combinationGrid|distributionExplorer|fillTable|geometryBoard|guessReveal|labeledDiagram|lineCrossing|markText|moleculeBuilder|numberLine|randomSimulation|scene|sheet|sourceComparison|stepSolver|unitCircle)$")')
$$;

DELETE FROM "mistakes" WHERE pg_temp.names_deleted_tool("snapshot");
DELETE FROM "library_steps" WHERE pg_temp.names_deleted_tool("content");
DELETE FROM "lesson_activity_drafts" WHERE pg_temp.names_deleted_tool("draft");
DELETE FROM "content_fixes"
WHERE "status" IN ('proposed', 'approved') AND pg_temp.names_deleted_tool("changes");

DROP FUNCTION pg_temp.names_deleted_tool(jsonb);
