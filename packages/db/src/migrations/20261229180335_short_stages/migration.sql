ALTER TABLE "plan_items" ADD COLUMN "stage_id" smallint;
ALTER TABLE "library_lessons" ADD COLUMN "cover_line" text;
ALTER TABLE "library_lessons" ADD COLUMN "icon_id" uuid;
ALTER TABLE "library_lessons" ADD COLUMN "set_title" text;
CREATE INDEX "library_lessons_icon_id_idx" ON "library_lessons" ("icon_id") WHERE (icon_id IS NOT NULL);
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_icon_id_fkey" FOREIGN KEY ("icon_id") REFERENCES "lesson_icons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The stages of the paths saved so far, cut as core's `listOldStageIds` reads them.
CREATE FUNCTION pg_temp.list_stage_sets()
RETURNS TABLE (item_id uuid, plan_id uuid, run integer, stage_set integer, fight boolean)
LANGUAGE plpgsql AS $$
#variable_conflict use_column
DECLARE
  item record;
  sets integer := 0;
  place integer := 0;
  room integer := 0;
BEGIN
  run := 0;
  stage_set := 0;

  FOR item IN
    WITH rows AS (
      SELECT i.id, i.plan_id, i.position, i.stage, i.kind = 'boss' AS fight,
        i.kind IN ('boss', 'checkpoint', 'practice') AS closer,
        COALESCE(i.lessons, 1) AS lessons,
        COALESCE(i.chapter_id, i.skill_id, i.id) AS topic
      FROM plan_items i JOIN plans p ON p.id = i.plan_id
      WHERE p.inputs_key LIKE 'stages:%'
        AND NOT (
          i.kind = 'checkpoint'
          AND COALESCE(jsonb_typeof(i.facts -> 'unitCall'), '') <> 'object'
          AND COALESCE(jsonb_typeof(i.facts -> 'firstLessonKey'), '') <> 'string'
        )
    ), marked AS (
      SELECT *,
        lag(id) OVER path IS NULL OR stage IS DISTINCT FROM lag(stage) OVER path AS new_run,
        closer IS DISTINCT FROM lag(closer) OVER path
          OR (NOT closer AND topic IS DISTINCT FROM lag(topic) OVER path) AS new_topic
      FROM rows
      WINDOW path AS (PARTITION BY rows.plan_id ORDER BY position)
    ), visits AS (
      SELECT *, count(*) FILTER (WHERE new_run OR new_topic) OVER path AS visit
      FROM marked
      WINDOW path AS (PARTITION BY marked.plan_id ORDER BY position)
    )
    SELECT *, (sum(lessons) OVER (PARTITION BY visits.plan_id, visit))::integer AS size
    FROM visits
    ORDER BY visits.plan_id, position
  LOOP
    IF item.new_run THEN
      run := run + 1;
    END IF;

    IF item.closer THEN
      IF item.new_run THEN
        stage_set := stage_set + 1;
      END IF;
    ELSE
      IF item.new_run OR item.new_topic THEN
        sets := (item.size + 3) / 4;
        place := 0;
        room := 0;
      END IF;

      IF room <= 0 THEN
        room := CASE
          WHEN place < sets THEN item.size / sets + (place < item.size % sets)::integer
          ELSE 4
        END;

        place := place + 1;
        stage_set := stage_set + 1;
      END IF;

      room := room - item.lessons;
    END IF;

    IF item.stage IS NOT NULL THEN
      item_id := item.id;
      plan_id := item.plan_id;
      fight := item.fight;
      RETURN NEXT;
    END IF;
  END LOOP;
END $$;

WITH listed AS MATERIALIZED (
  SELECT * FROM pg_temp.list_stage_sets()
), sets AS (
  SELECT plan_id, run, stage_set, bool_or(fight) AS fight FROM listed GROUP BY 1, 2, 3
), ranked AS (
  SELECT plan_id, stage_set,
    row_number() OVER (PARTITION BY run ORDER BY fight DESC, stage_set DESC) = 1 AS keeps
  FROM sets
), highest AS (
  SELECT p.id AS plan_id, GREATEST(p.last_stage, max(i.stage)) AS stage
  FROM plans p JOIN plan_items i ON i.plan_id = p.id
  GROUP BY p.id
), named AS (
  SELECT stage_set, keeps,
    highest.stage + count(*) FILTER (WHERE NOT keeps) OVER (
      PARTITION BY ranked.plan_id ORDER BY stage_set
    ) AS stage_id
  FROM ranked JOIN highest USING (plan_id)
)
UPDATE plan_items i
SET stage_id = CASE WHEN named.keeps THEN i.stage ELSE named.stage_id END
FROM listed JOIN named USING (stage_set)
WHERE i.id = listed.item_id;

UPDATE plans p
SET inputs_key = 'stages:2:' || substr(p.inputs_key, 8),
  last_stage = GREATEST(p.last_stage, (SELECT max(i.stage_id) FROM plan_items i WHERE i.plan_id = p.id))
WHERE p.inputs_key LIKE 'stages:%';

DROP FUNCTION pg_temp.list_stage_sets();
