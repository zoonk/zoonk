-- Chapter challenges become `simulation` steps with a `case` screen. This is the same conversion as
-- `toChapterCase` in packages/core/src/library/challenges/challenge-case.ts, which a test proves
-- against this file: nodes become beats ordered so every `goto` points later, meter effects become
-- `add`s clamped to 0–100 on meters named meter1, meter2…, `next` becomes `goto` or `end`, and
-- endings become outcomes. Saved answers and unfinished places keep each pick at its beat.

CREATE FUNCTION pg_temp.challenge_meter_op(change NUMERIC, meter TEXT) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'amount',
    CASE
      WHEN change >= 0 THEN format('min(%s, 100 - %s)', change, meter)
      ELSE format('max(%s, -%s)', change, meter)
    END,
    'op', 'add',
    'quantity', meter
  )
$$;

CREATE FUNCTION pg_temp.challenge_to_case(content JSONB) RETURNS JSONB
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  node_ids JSONB := (
    SELECT COALESCE(jsonb_agg(node->>'id'), '[]'::JSONB)
    FROM jsonb_array_elements(content->'nodes') AS node
  );
  depth JSONB := jsonb_build_object(content->>'startNodeId', 0);
  meter_ids JSONB := (
    SELECT COALESCE(jsonb_object_agg(meter->>'id', 'meter' || position), '{}'::JSONB)
    FROM jsonb_array_elements(content->'meters') WITH ORDINALITY AS meters(meter, position)
  );
  node JSONB;
  choice JSONB;
  at INT;
BEGIN
  FOR pass IN 1..jsonb_array_length(content->'nodes') LOOP
    FOR node IN SELECT value FROM jsonb_array_elements(content->'nodes') LOOP
      at := (depth->>(node->>'id'))::INT;

      IF at IS NOT NULL THEN
        FOR choice IN SELECT value FROM jsonb_array_elements(node->'choices') LOOP
          IF node_ids ? (choice->>'next')
            AND COALESCE((depth->>(choice->>'next'))::INT, -1) < at + 1 THEN
            depth := depth || jsonb_build_object(choice->>'next', at + 1);
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'beats', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', nodes.node->'id',
          'messages', nodes.node->'messages',
          'moves', (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', choices.choice->'id',
                'label', choices.choice->'text',
                'notes', choices.choice->'notes',
                'ops', (
                  SELECT COALESCE(jsonb_agg(
                    pg_temp.challenge_meter_op(
                      (effects.effect->>'change')::NUMERIC,
                      meter_ids->>(effects.effect->>'meter')
                    ) ORDER BY effects.position
                  ), '[]'::JSONB)
                  FROM jsonb_array_elements(choices.choice->'effects')
                    WITH ORDINALITY AS effects(effect, position)
                  WHERE meter_ids ? (effects.effect->>'meter')
                ) || jsonb_build_array(
                  CASE
                    WHEN node_ids ? (choices.choice->>'next')
                      THEN jsonb_build_object('beat', choices.choice->'next', 'op', 'goto')
                    ELSE jsonb_build_object('op', 'end', 'outcome', choices.choice->'next')
                  END
                ),
                'quality', choices.choice->'quality',
                'replies', choices.choice->'replies'
              ) || CASE
                WHEN choices.choice ? 'timeJump'
                  THEN jsonb_build_object('timeJump', choices.choice->'timeJump')
                ELSE '{}'::JSONB
              END
              ORDER BY choices.position
            )
            FROM jsonb_array_elements(nodes.node->'choices') WITH ORDINALITY AS choices(choice, position)
          ),
          'prompt', nodes.node->'prompt'
        ) || CASE
          WHEN nodes.node ? 'visual' THEN jsonb_build_object('visual', nodes.node->'visual')
          ELSE '{}'::JSONB
        END
        ORDER BY (depth->>(nodes.node->>'id'))::INT NULLS LAST, nodes.position
      ), '[]'::JSONB)
      FROM jsonb_array_elements(content->'nodes') WITH ORDINALITY AS nodes(node, position)
    ),
    'meters', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'goodWhen', meters.meter->'goodWhen',
          'id', 'meter' || meters.position,
          'label', meters.meter->'label',
          'start', meters.meter->'start'
        ) ORDER BY meters.position
      ), '[]'::JSONB)
      FROM jsonb_array_elements(content->'meters') WITH ORDINALITY AS meters(meter, position)
    ),
    'mission', content->'mission',
    'outcomes', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object('id', endings.ending->'id', 'text', endings.ending->'outcome')
        ORDER BY endings.position
      ), '[]'::JSONB)
      FROM jsonb_array_elements(content->'endings') WITH ORDINALITY AS endings(ending, position)
    ),
    'panels', content->'panels',
    'setting', content->'setting',
    'skills', content->'skills',
    'team', content->'team',
    'title', content->'title',
    'variant', content->'variant'
  ) || CASE
    WHEN content ? 'deadline' THEN jsonb_build_object('deadline', content->'deadline')
    ELSE '{}'::JSONB
  END;
END;
$$;

CREATE FUNCTION pg_temp.challenge_choices(content JSONB, choice_ids JSONB) RETURNS JSONB
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  at TEXT := content->>'startNodeId';
  node JSONB;
  choice JSONB;
  choice_id TEXT;
  result JSONB := '[]'::JSONB;
BEGIN
  IF jsonb_typeof(choice_ids) IS DISTINCT FROM 'array' THEN
    RETURN NULL;
  END IF;

  FOR choice_id IN SELECT value FROM jsonb_array_elements_text(choice_ids) LOOP
    node := (SELECT item FROM jsonb_array_elements(content->'nodes') AS item WHERE item->>'id' = at);
    choice := (
      SELECT item FROM jsonb_array_elements(node->'choices') AS item WHERE item->>'id' = choice_id
    );

    IF choice IS NULL THEN
      RETURN NULL;
    END IF;

    result := result || jsonb_build_array(
      jsonb_build_object('beat', at, 'inputs', '{}'::JSONB, 'move', choice_id)
    );
    at := choice->>'next';
  END LOOP;

  RETURN result;
END;
$$;

-- A learner may have played the step or one of its versions: the first whose graph fits the picks.
CREATE FUNCTION pg_temp.challenge_step_choices(played_step UUID, choice_ids JSONB) RETURNS JSONB
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    (
      SELECT pg_temp.challenge_choices(versions.content, choice_ids)
      FROM (
        SELECT content, 0 AS rank, id FROM library_steps WHERE id = played_step
        UNION ALL
        SELECT content, 1 AS rank, id FROM step_variants WHERE step_id = played_step
      ) AS versions
      WHERE pg_temp.challenge_choices(versions.content, choice_ids) IS NOT NULL
      ORDER BY versions.rank, versions.id
      LIMIT 1
    ),
    '[]'::JSONB
  )
$$;

UPDATE attempts
SET answer = jsonb_build_object(
  'choices', pg_temp.challenge_step_choices(attempts.step_id, attempts.answer->'choiceIds'),
  'kind', 'simulation'
)
FROM library_steps
WHERE library_steps.id = attempts.step_id
  AND library_steps.kind = 'challenge'
  AND attempts.answer->>'kind' = 'challenge';

UPDATE learning_events
SET place = (learning_events.place - 'challenges') || jsonb_build_object(
  'cases', (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'choices', pg_temp.challenge_step_choices((path->>'stepId')::UUID, path->'choiceIds'),
        'stepId', path->'stepId'
      ) ORDER BY position
    ), '[]'::JSONB)
    FROM jsonb_array_elements(learning_events.place->'challenges') WITH ORDINALITY AS paths(path, position)
  )
)
WHERE learning_events.place ? 'challenges';

UPDATE step_variants
SET content = jsonb_build_object(
  'case', pg_temp.challenge_to_case(step_variants.content),
  'screen', jsonb_build_object('kind', 'case')
)
FROM library_steps
WHERE library_steps.id = step_variants.step_id AND library_steps.kind = 'challenge';

UPDATE library_steps
SET
  content = jsonb_build_object(
    'case', pg_temp.challenge_to_case(content),
    'screen', jsonb_build_object('kind', 'case')
  ),
  kind = 'simulation'
WHERE kind = 'challenge';
