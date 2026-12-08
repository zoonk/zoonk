/*
  Warnings:

  - Made the column `subject_is_discipline` on table `goals` required. This step will fail if there are existing NULL values in that column.
  - Made the column `language` on table `localized_exam_skill_graphs` required. This step will fail if there are existing NULL values in that column.

*/
-- The view, trigger and function served the release before the graph language existed.
DROP VIEW "exam_skill_graphs";
DROP TRIGGER "exam_graph_document_language" ON "localized_exam_skill_graphs";
DROP FUNCTION "set_exam_graph_document_language"();

-- Goals the release before the column existed wrote are not about a discipline.
UPDATE "goals" SET "subject_is_discipline" = false WHERE "subject_is_discipline" IS NULL;

-- A graph without a language is in its notice's.
UPDATE "localized_exam_skill_graphs" AS graph
SET "language" = lower(split_part(replace(blueprint.language,'_','-'), '-', 1))
FROM "exam_blueprints" AS blueprint
WHERE blueprint."id" = graph."exam_blueprint_id" AND graph."language" IS NULL;

-- AlterTable
ALTER TABLE "goals" ALTER COLUMN "subject_is_discipline" SET NOT NULL;

-- AlterTable
ALTER TABLE "localized_exam_skill_graphs" ALTER COLUMN "language" SET NOT NULL;
