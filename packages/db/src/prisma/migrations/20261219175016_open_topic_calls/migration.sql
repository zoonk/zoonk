-- AlterTable
ALTER TABLE "language_conversations" ADD COLUMN     "spoke" BOOLEAN,
ADD COLUMN     "unit_evidence" BOOLEAN;

UPDATE language_conversations
SET spoke = spoken_seconds > 0 OR cardinality(objectives_met) > 0,
    unit_evidence = CASE
      WHEN kind IN ('practice', 'checkpoint') AND status = 'completed'
        AND jsonb_typeof(scenario->'objectives') = 'array'
      THEN jsonb_array_length(scenario->'objectives') > 0
        AND cardinality(objectives_met) >= ceil(jsonb_array_length(scenario->'objectives') * 0.7)
      ELSE false
    END;

CREATE FUNCTION pg_temp.open_topic_review(feedback jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT jsonb_build_object(
    'kind', 'call',
    'communication', feedback->'encouragement',
    'strength', CASE
      WHEN trim(feedback->'wentWell'->>0) ~ '[.!?。！？]$'
        AND trim(feedback->'wentWell'->>0) !~ '[.]{2,}$'
      THEN feedback->'wentWell'->0
    END,
    'corrections', CASE WHEN jsonb_typeof(feedback->'improve') = 'object' THEN
      jsonb_build_array(jsonb_build_object(
        'why', feedback->'improve'->'why',
        'occurrences', jsonb_build_array((feedback->'improve') - 'why')
      )) ELSE '[]'::jsonb END,
    'pronunciation', '[]'::jsonb
  );
$$;

UPDATE language_conversations
SET feedback = pg_temp.open_topic_review(feedback)
WHERE feedback->>'kind' = 'call' AND feedback ? 'encouragement';

UPDATE lesson_questions
SET context_snapshot = jsonb_set(
  context_snapshot - 'objectives' #- '{call,usedHelp}' #- '{result,passed}' #- '{result,stars}',
  '{review}',
  CASE WHEN context_snapshot->'review' ? 'encouragement'
    THEN pg_temp.open_topic_review(context_snapshot->'review')
    ELSE context_snapshot->'review'
  END
)
WHERE context_snapshot #>> '{scope,kind}' = 'call'
  AND context_snapshot #>> '{call,kind}' IN ('practice', 'checkpoint')
  AND context_snapshot ? 'review';

UPDATE lesson_questions
SET context_snapshot = jsonb_set(
  context_snapshot,
  '{screen}',
  jsonb_set(
    (context_snapshot->'screen') - 'objectives' #- '{call,usedHelp}' #- '{result,passed}' #- '{result,stars}',
    '{review}',
    CASE WHEN context_snapshot #> '{screen,review}' ? 'encouragement'
      THEN pg_temp.open_topic_review(context_snapshot #> '{screen,review}')
      ELSE context_snapshot #> '{screen,review}'
    END
  )
)
WHERE context_snapshot #>> '{screen,scope,kind}' = 'call'
  AND context_snapshot #>> '{screen,call,kind}' IN ('practice', 'checkpoint')
  AND context_snapshot->'screen' ? 'review';

DELETE FROM conversation_scenarios;
UPDATE learner_call_scenarios
SET content = NULL, model = NULL, prompt_version = NULL, run_id = NULL, generated_at = NULL
WHERE content IS NOT NULL;

DELETE FROM language_conversations AS c
WHERE kind IN ('practice', 'checkpoint') AND status = 'ready' AND started_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM live_call_connections WHERE conversation_id = c.id);
