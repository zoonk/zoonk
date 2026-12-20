-- A formula's model shows numbers that follow from the formula it teaches, never figures about the
-- world, so it carries no data note. Remove `data` from every stored formula model, wherever an
-- activity or an explanation's explored model is kept, so apps draw the note from `data` alone.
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

UPDATE library_steps SET content = pg_temp.without_model_data(content)
WHERE content::text LIKE '%"formulaModel"%';

UPDATE library_steps SET staged_item = pg_temp.without_model_data(staged_item)
WHERE staged_item::text LIKE '%"formulaModel"%';

UPDATE items SET content = pg_temp.without_model_data(content)
WHERE content::text LIKE '%"formulaModel"%';

UPDATE item_sets SET content = pg_temp.without_model_data(content)
WHERE content::text LIKE '%"formulaModel"%';

UPDATE library_lessons SET held_back_drafts = pg_temp.without_model_data(held_back_drafts)
WHERE held_back_drafts::text LIKE '%"formulaModel"%';

UPDATE lesson_activity_drafts SET draft = pg_temp.without_model_data(draft)
WHERE draft::text LIKE '%"formulaModel"%';

UPDATE tutor_figures SET content = pg_temp.without_model_data(content)
WHERE content::text LIKE '%"formulaModel"%';

UPDATE lesson_questions SET context_snapshot = pg_temp.without_model_data(context_snapshot)
WHERE context_snapshot::text LIKE '%"formulaModel"%';

UPDATE lesson_questions SET tool_offer = pg_temp.without_model_data(tool_offer)
WHERE tool_offer::text LIKE '%"formulaModel"%';

UPDATE mistakes SET snapshot = pg_temp.without_model_data(snapshot)
WHERE snapshot::text LIKE '%"formulaModel"%';

UPDATE mistake_practice_rounds SET steps = pg_temp.without_model_data(steps)
WHERE steps::text LIKE '%"formulaModel"%';

UPDATE study_session_blocks SET payload = pg_temp.without_model_data(payload)
WHERE payload::text LIKE '%"formulaModel"%';

DROP FUNCTION pg_temp.without_model_data(jsonb);
