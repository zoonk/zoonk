DROP TRIGGER keep_mock_reserve ON items;
DROP TRIGGER keep_mock_reserve ON item_sets;
DROP FUNCTION keep_mock_reserve();

DROP TABLE "academy_shelf_titles";
ALTER TABLE "academy_courses" DROP COLUMN "shelf_id";
DROP TABLE "academy_shelves";
DROP TABLE "brand_domains";
ALTER TABLE "brand_handover_agreements" DROP COLUMN "followed_at", DROP COLUMN "news_seen_at";
ALTER TABLE "brand_openings" DROP COLUMN "asks";
ALTER TABLE "brand_pages" DROP COLUMN "product_lines";
ALTER TABLE "brand_people" DROP COLUMN "followed_at", DROP COLUMN "news_seen_at";
ALTER TABLE "item_sets" DROP COLUMN "mock_only";
ALTER TABLE "items" DROP COLUMN "mock_only";

-- The stage ids of every path saved before stages got short, worked out from `stage` as v2.17.0 does at
-- each read: the release before it left some paths without ids, or with ids from an earlier cut. Undo's
-- snapshots of those paths get theirs too, past the ids of the plan they go back to.
CREATE TEMP TABLE old_path_rows ON COMMIT DROP AS
SELECT row.*,
  row.kind = 'checkpoint'
    AND COALESCE(jsonb_typeof(row.facts -> 'unitCall'), '') <> 'object'
    AND COALESCE(row.facts ->> 'firstLessonKey', '') = '' AS retired
FROM (
  SELECT p.id AS path_id, p.id AS plan_id, false AS is_snapshot, i.position::bigint AS place, i.stage,
    i.kind::text AS kind, i.facts, COALESCE(i.lessons, 1)::integer AS lessons,
    COALESCE(i.chapter_id, i.skill_id, i.id)::text AS topic
  FROM plan_items i JOIN plans p ON p.id = i.plan_id
  WHERE p.inputs_key IS NULL OR p.inputs_key NOT LIKE 'stages:2:%'
  UNION ALL
  SELECT s.id, c.plan_id, true, listed.place, (listed.item ->> 'stage')::smallint,
    listed.item ->> 'kind', listed.item -> 'facts', COALESCE((listed.item ->> 'lessons')::integer, 1),
    COALESCE(listed.item ->> 'chapterId', listed.item ->> 'skillId', listed.item ->> 'id')
  FROM plan_change_snapshots s
  JOIN plan_changes c ON c.id = s.change_id
  CROSS JOIN LATERAL jsonb_array_elements(s.plan -> 'items') WITH ORDINALITY listed (item, place)
  WHERE s.plan ->> 'inputsKey' IS NULL OR s.plan ->> 'inputsKey' NOT LIKE 'stages:2:%'
) row;

ANALYZE old_path_rows;

CREATE FUNCTION pg_temp.list_stage_sets()
RETURNS TABLE (path_id uuid, place bigint, run integer, stage_set integer, fight boolean)
LANGUAGE plpgsql AS $$
#variable_conflict use_column
DECLARE
  item record;
  sets integer := 0;
  filled integer := 0;
  room integer := 0;
BEGIN
  run := 0;
  stage_set := 0;

  FOR item IN
    WITH marked AS (
      SELECT *, kind IN ('boss', 'checkpoint', 'practice') AS closer,
        lag(place) OVER path IS NULL OR stage IS DISTINCT FROM lag(stage) OVER path AS new_run,
        (kind IN ('boss', 'checkpoint', 'practice'))
          IS DISTINCT FROM lag(kind IN ('boss', 'checkpoint', 'practice')) OVER path
          OR topic IS DISTINCT FROM lag(topic) OVER path AS new_topic
      FROM old_path_rows WHERE NOT retired
      WINDOW path AS (PARTITION BY old_path_rows.path_id ORDER BY place)
    ), visits AS (
      SELECT *, count(*) FILTER (WHERE new_run OR new_topic) OVER path AS visit
      FROM marked
      WINDOW path AS (PARTITION BY marked.path_id ORDER BY place)
    )
    SELECT *, (sum(lessons) OVER (PARTITION BY visits.path_id, visit))::integer AS size
    FROM visits
    ORDER BY visits.path_id, place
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
        filled := 0;
        room := 0;
      END IF;

      IF room <= 0 THEN
        room := CASE
          WHEN filled < sets THEN item.size / sets + (filled < item.size % sets)::integer
          ELSE 4
        END;

        filled := filled + 1;
        stage_set := stage_set + 1;
      END IF;

      room := room - item.lessons;
    END IF;

    IF item.stage IS NOT NULL THEN
      path_id := item.path_id;
      place := item.place;
      fight := item.kind = 'boss';
      RETURN NEXT;
    END IF;
  END LOOP;
END $$;

-- The set a fight follows keeps the old id, which names the fight, or the last set without one.
CREATE TEMP TABLE new_stage_ids ON COMMIT DROP AS
WITH listed AS MATERIALIZED (
  SELECT * FROM pg_temp.list_stage_sets()
), sets AS (
  SELECT path_id, run, stage_set, bool_or(fight) AS fight FROM listed GROUP BY 1, 2, 3
), ranked AS (
  SELECT path_id, stage_set,
    row_number() OVER (PARTITION BY run ORDER BY fight DESC, stage_set DESC) = 1 AS keeps
  FROM sets
), highest AS (
  SELECT p.id AS plan_id, GREATEST(p.last_stage, max(old.stage)) AS stage
  FROM plans p JOIN old_path_rows old ON old.plan_id = p.id
  WHERE NOT old.retired
  GROUP BY p.id
), paths AS (
  SELECT DISTINCT path_id, plan_id, is_snapshot FROM old_path_rows
), given AS (
  SELECT stage_set, keeps,
    highest.stage + count(*) FILTER (WHERE NOT keeps) OVER (
      PARTITION BY plan_id ORDER BY is_snapshot, path_id, stage_set
    ) AS stage_id
  FROM ranked JOIN paths USING (path_id) JOIN highest USING (plan_id)
)
SELECT old.path_id, old.plan_id, old.place,
  (CASE WHEN given.keeps THEN old.stage ELSE given.stage_id END)::smallint AS stage_id
FROM old_path_rows old
LEFT JOIN listed USING (path_id, place)
LEFT JOIN given USING (stage_set)
WHERE old.stage IS NOT NULL;

ANALYZE new_stage_ids;

-- Most plans hold these ids already, and stay as they are.
CREATE TEMP TABLE unsettled_plans ON COMMIT DROP AS
SELECT new.plan_id, max(new.stage_id) AS last_stage
FROM new_stage_ids new
WHERE new.plan_id IN (
  SELECT other.plan_id FROM new_stage_ids other
  LEFT JOIN plan_items i ON i.plan_id = other.path_id AND i.position = other.place
  WHERE i.id IS NULL OR i.stage_id IS DISTINCT FROM other.stage_id
)
GROUP BY new.plan_id;

-- Without `stage`, v2.17.0 reads the ids saved here too, until the next release is live.
UPDATE plan_items i SET stage = NULL, stage_id = new.stage_id
FROM new_stage_ids new JOIN unsettled_plans USING (plan_id)
WHERE new.path_id = i.plan_id AND new.place = i.position;

UPDATE plan_change_snapshots s SET plan = jsonb_set(s.plan, '{items}', moved.items)
FROM (
  SELECT stored.id, jsonb_agg(
    CASE WHEN new.path_id IS NULL THEN listed.item
      ELSE listed.item - 'stage' || jsonb_build_object('stageId', new.stage_id)
    END ORDER BY listed.place
  ) AS items
  FROM plan_change_snapshots stored
  CROSS JOIN LATERAL jsonb_array_elements(stored.plan -> 'items') WITH ORDINALITY listed (item, place)
  LEFT JOIN new_stage_ids new ON new.path_id = stored.id AND new.place = listed.place
  GROUP BY stored.id
  HAVING count(new.path_id) > 0
) moved
WHERE moved.id = s.id;

-- So the plan never gives a stage an id one of these holds. The version turns away a write that read the
-- plan before this, which would put the old number back.
UPDATE plans p SET last_stage = GREATEST(p.last_stage, new.last_stage), input_version = p.input_version + 1
FROM unsettled_plans new
WHERE new.plan_id = p.id;

DROP FUNCTION pg_temp.list_stage_sets();
