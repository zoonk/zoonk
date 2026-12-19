WITH copies AS (
  SELECT 'mistake' AS source, id, snapshot #> '{replay,lesson,step,content}' AS content,
    snapshot #>> '{replay,lesson,step,id}' AS step_id
  FROM mistakes
  WHERE snapshot #>> '{replay,lesson,step,content,template}' = 'argumentBuilder'
  UNION ALL
  SELECT 'variant', id, content, step_id::text
  FROM step_variants
  WHERE content->>'template' = 'argumentBuilder'
),
reasoning AS (
  SELECT copies.source, copies.id, card.position, card.value AS card, card.value->>'id' AS old_id,
    CASE WHEN EXISTS (
      SELECT 1 FROM jsonb_array_elements(copies.content #> '{fields,evidence}') AS evidence
      WHERE evidence->>'id' = card.value->>'id'
    ) THEN COALESCE(
      (
        SELECT screen.content #>> ARRAY['fields', 'slots', '1', 'cards', (card.position - 1)::text, 'id']
        FROM library_steps AS screen
        WHERE screen.id::text = copies.step_id
          AND screen.content->>'template' = 'slots'
          AND screen.content #>> ARRAY['fields', 'slots', '1', 'cards', (card.position - 1)::text, 'text'] = card.value->>'text'
      ),
      gen_random_uuid()::text
    ) ELSE card.value->>'id' END AS new_id
  FROM copies
  CROSS JOIN LATERAL jsonb_array_elements(copies.content #> '{fields,reasoning}') WITH ORDINALITY AS card(value, position)
),
converted AS (
  SELECT copies.source, copies.id, copies.content || jsonb_build_object(
    'template', 'slots',
    'fields', jsonb_build_object(
      'lead', copies.content #> '{fields,claim}',
      'slots', jsonb_build_array(
        jsonb_build_object(
          'label', 'Evidence',
          'cards', (
            SELECT jsonb_agg(
              (card - 'isStrong' - 'quote') || jsonb_build_object(
                'id', card->>'id',
                'accepted', card->'isStrong',
                'text', COALESCE(card->'quote', card->'text')
              ) ORDER BY position
            )
            FROM jsonb_array_elements(copies.content #> '{fields,evidence}') WITH ORDINALITY AS cards(card, position)
          )
        ),
        jsonb_build_object(
          'label', 'Reasoning',
          'cards', (
            SELECT jsonb_agg(
              (reasoning.card - 'isStrong' - 'quote') || jsonb_build_object(
                'id', reasoning.new_id,
                'accepted', reasoning.card->'isStrong',
                'text', COALESCE(reasoning.card->'quote', reasoning.card->'text')
              ) ORDER BY reasoning.position
            )
            FROM reasoning
            WHERE reasoning.source = copies.source AND reasoning.id = copies.id
          )
        )
      )
    )
  ) AS content
  FROM copies
),
mistake_updates AS (
  UPDATE mistakes
  SET snapshot = jsonb_set(mistakes.snapshot, '{replay,lesson,step,content}', converted.content)
  FROM converted
  WHERE converted.source = 'mistake' AND converted.id = mistakes.id
  RETURNING mistakes.id, mistakes.attempt_id
),
-- The argument player saved the evidence pick, then the reasoning pick.
attempt_updates AS (
  UPDATE attempts
  SET answer = jsonb_set(attempts.answer, '{answer,ids,1}', to_jsonb(reasoning.new_id))
  FROM mistake_updates
  JOIN reasoning ON reasoning.source = 'mistake' AND reasoning.id = mistake_updates.id
  WHERE attempts.id = mistake_updates.attempt_id
    AND attempts.answer #>> '{answer,kind}' = 'selection'
    AND attempts.answer #>> '{answer,ids,1}' = reasoning.old_id
    AND reasoning.new_id <> reasoning.old_id
)
UPDATE step_variants
SET content = converted.content
FROM converted
WHERE converted.source = 'variant' AND converted.id = step_variants.id;
