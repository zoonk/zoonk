-- Research stored the SAT twice: once under the organizer's country ("US:sat") and once as an exam
-- run the same in every country ("ZZ:sat"), so its learners were split across two blueprints. The
-- first one keeps everything: the second's learners, items, mocks and results move onto it, a skill
-- graph, word list, cutoff or weight it lacks moves too, and the second is deleted. The kept one is
-- stored as "ZZ", so a learner who gave any country can take it. Databases without both are left as
-- they are.
CREATE TEMP TABLE "merged_exam_blueprints" ("kept" UUID NOT NULL, "duplicate" UUID NOT NULL);

INSERT INTO "merged_exam_blueprints" ("kept", "duplicate")
SELECT "kept"."id", "duplicate"."id"
FROM "exam_blueprints" AS "kept", "exam_blueprints" AS "duplicate"
WHERE "kept"."id" = '01a1a275-e416-7615-b1b5-dc06ac570da7'
  AND "duplicate"."id" = '01a24536-0f22-794b-8a27-86bcdd4c70b4';

UPDATE "goals" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "goals"."exam_blueprint_id" = "m"."duplicate";

UPDATE "items" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "items"."exam_blueprint_id" = "m"."duplicate";

UPDATE "item_sets" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "item_sets"."exam_blueprint_id" = "m"."duplicate";

UPDATE "mock_exams" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "mock_exams"."exam_blueprint_id" = "m"."duplicate";

UPDATE "exam_results" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "exam_results"."exam_blueprint_id" = "m"."duplicate";

UPDATE "anonymous_mock_answers" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "anonymous_mock_answers"."exam_blueprint_id" = "m"."duplicate";

UPDATE "anonymous_exam_results" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "anonymous_exam_results"."exam_blueprint_id" = "m"."duplicate";

UPDATE "source_change_notices" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m" WHERE "source_change_notices"."exam_blueprint_id" = "m"."duplicate";

UPDATE "target_cutoffs" AS "row" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m"
WHERE "row"."exam_blueprint_id" = "m"."duplicate"
  AND NOT EXISTS (
    SELECT 1 FROM "target_cutoffs" AS "other"
    WHERE "other"."exam_blueprint_id" = "m"."kept"
      AND "other"."target_key" = "row"."target_key"
      AND "other"."year" = "row"."year"
  );

UPDATE "exam_course_weights" AS "row" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m"
WHERE "row"."exam_blueprint_id" = "m"."duplicate"
  AND NOT EXISTS (
    SELECT 1 FROM "exam_course_weights" AS "other"
    WHERE "other"."exam_blueprint_id" = "m"."kept"
      AND "other"."target_key" = "row"."target_key"
      AND "other"."year" = "row"."year"
  );

UPDATE "exam_blueprint_words" AS "row" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m"
WHERE "row"."exam_blueprint_id" = "m"."duplicate"
  AND NOT EXISTS (
    SELECT 1 FROM "exam_blueprint_words" AS "other"
    WHERE "other"."exam_blueprint_id" = "m"."kept" AND "other"."language" = "row"."language"
  );

UPDATE "localized_exam_skill_graphs" AS "row" SET "exam_blueprint_id" = "m"."kept"
FROM "merged_exam_blueprints" AS "m"
WHERE "row"."exam_blueprint_id" = "m"."duplicate"
  AND NOT EXISTS (
    SELECT 1 FROM "localized_exam_skill_graphs" AS "other"
    WHERE "other"."exam_blueprint_id" = "m"."kept" AND "other"."language" = "row"."language"
  );

-- An onboarding draft that matched the deleted one starts its goal on the kept one.
UPDATE "onboarding_drafts"
SET "understanding" = replace("onboarding_drafts"."understanding"::text, "m"."duplicate"::text, "m"."kept"::text)::jsonb
FROM "merged_exam_blueprints" AS "m"
WHERE "onboarding_drafts"."understanding"::text LIKE '%' || "m"."duplicate"::text || '%';

-- A learner's owed mock supply follows their goal; work owed on the deleted blueprint's own content
-- goes with it.
UPDATE "follow_ups"
SET "input" = jsonb_set("follow_ups"."input", '{examBlueprintId}', to_jsonb("m"."kept"::text))
FROM "merged_exam_blueprints" AS "m"
WHERE "follow_ups"."kind" = 'prepare_mock_supply'
  AND "follow_ups"."input"->>'examBlueprintId' = "m"."duplicate"::text;

DELETE FROM "follow_ups"
USING "merged_exam_blueprints" AS "m"
WHERE "follow_ups"."input"->>'examBlueprintId' = "m"."duplicate"::text;

DELETE FROM "exam_blueprints"
USING "merged_exam_blueprints" AS "m"
WHERE "exam_blueprints"."id" = "m"."duplicate";

UPDATE "exam_blueprints" SET "country" = 'ZZ', "identity_key" = 'ZZ:sat'
FROM "merged_exam_blueprints" AS "m"
WHERE "exam_blueprints"."id" = "m"."kept";

DROP TABLE "merged_exam_blueprints";
