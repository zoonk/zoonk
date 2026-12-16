CREATE FUNCTION pg_temp.with_rounds(graph JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT graph || COALESCE(jsonb_object_agg(list.key, (
    SELECT COALESCE(jsonb_agg(
      CASE WHEN jsonb_typeof(entry.skill) = 'object' THEN
        entry.skill
          || CASE WHEN entry.skill ? 'phase' AND NOT entry.skill ? 'round'
            THEN jsonb_build_object('round', entry.skill -> 'phase') ELSE '{}' END
          || CASE WHEN entry.skill ->> 'area' IS NULL AND named.phase <> ''
            THEN jsonb_build_object('area', named.phase) ELSE '{}' END
      ELSE entry.skill END
      ORDER BY entry.position
    ), '[]')
    FROM jsonb_array_elements(graph -> list.key) WITH ORDINALITY AS entry(skill, position)
    CROSS JOIN LATERAL (
      SELECT CASE WHEN entry.skill ->> 'phase' ~ '^\d{1,4}$'
        THEN graph -> 'phases' -> (entry.skill ->> 'phase')::int ->> 'name' END AS phase
    ) named
  )), '{}')
  FROM unnest(ARRAY['skills', 'optionSkills', 'extraSkills']) AS list(key)
  WHERE jsonb_typeof(graph -> list.key) = 'array'
$$;

UPDATE "plans" SET "graph" = pg_temp.with_rounds("graph")
WHERE jsonb_typeof("graph") = 'object';

UPDATE "localized_exam_skill_graphs" SET "graph" = pg_temp.with_rounds("graph")
WHERE jsonb_typeof("graph") = 'object';

UPDATE "language_skill_graphs" SET "graph" = pg_temp.with_rounds("graph")
WHERE jsonb_typeof("graph") = 'object';

UPDATE "plan_change_snapshots"
SET "plan" = jsonb_set("plan", '{state,graph}', pg_temp.with_rounds("plan" #> '{state,graph}'))
WHERE jsonb_typeof("plan" #> '{state,graph}') = 'object';

DROP FUNCTION pg_temp.with_rounds(JSONB);
