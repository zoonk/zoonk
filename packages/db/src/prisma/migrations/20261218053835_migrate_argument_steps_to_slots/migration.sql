UPDATE library_steps
SET content = content || jsonb_build_object(
  'template', 'slots',
  'fields', jsonb_build_object(
    'lead', content #> '{fields,claim}',
    'slots', (
      SELECT jsonb_agg(jsonb_build_object(
        'label', part.label,
        'cards', (
          SELECT jsonb_agg(
            (card - 'isStrong' - 'quote') || jsonb_build_object(
              'id', CASE WHEN part.key = 'reasoning' AND EXISTS (
                SELECT 1 FROM jsonb_array_elements(content #> '{fields,evidence}') AS evidence
                WHERE evidence->>'id' = card->>'id'
              ) THEN gen_random_uuid()::text ELSE card->>'id' END,
              'accepted', card->'isStrong',
              'text', COALESCE(card->'quote', card->'text')
            ) ORDER BY position
          )
          FROM jsonb_array_elements(content->'fields'->part.key) WITH ORDINALITY AS cards(card, position)
        )
      ) ORDER BY part.key)
      FROM (VALUES ('evidence', 'Evidence'), ('reasoning', 'Reasoning')) AS part(key, label)
    )
  )
)
WHERE kind = 'activity' AND content->>'template' = 'argumentBuilder';
