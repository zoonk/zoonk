-- A formula's model carries no data note, and reading stored content drops it. A mistake's replay is
-- the one copy the learner gets back as it was saved, so remove `data` from the formula models there.
CREATE FUNCTION pg_temp.without_model_data(value jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF jsonb_typeof(value) = 'object' THEN
    RETURN (
      SELECT coalesce(jsonb_object_agg(entries.key, pg_temp.without_model_data(entries.value)), '{}'::jsonb)
      FROM jsonb_each(
        CASE WHEN value ->> 'template' = 'formulaModel' THEN value - 'data' ELSE value END
      ) AS entries
    );
  END IF;

  IF jsonb_typeof(value) = 'array' THEN
    RETURN (
      SELECT coalesce(jsonb_agg(pg_temp.without_model_data(entries.value) ORDER BY entries.n), '[]'::jsonb)
      FROM jsonb_array_elements(value) WITH ORDINALITY AS entries(value, n)
    );
  END IF;

  RETURN value;
END
$$;

UPDATE mistakes SET snapshot = pg_temp.without_model_data(snapshot)
WHERE jsonb_path_exists(snapshot, 'lax $.** ? (@.template == "formulaModel" && exists(@.data))');

DROP FUNCTION pg_temp.without_model_data(jsonb);
