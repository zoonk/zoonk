/*
  Warnings:

  - You are about to drop the column `used_help` on the `language_conversations` table. All the data in the column will be lost.
  - Made the column `spoke` on table `language_conversations` required. This step will fail if there are existing NULL values in that column.
  - Made the column `unit_evidence` on table `language_conversations` required. This step will fail if there are existing NULL values in that column.

*/
UPDATE language_conversations
SET spoke = spoken_seconds > 0 OR cardinality(objectives_met) > 0
WHERE spoke IS NULL;

UPDATE language_conversations
SET unit_evidence = CASE
      WHEN kind IN ('practice', 'checkpoint') AND status = 'completed'
        AND jsonb_typeof(scenario->'objectives') = 'array'
      THEN jsonb_array_length(scenario->'objectives') > 0
        AND cardinality(objectives_met) >= ceil(jsonb_array_length(scenario->'objectives') * 0.7)
      ELSE false
    END
WHERE unit_evidence IS NULL;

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
  AND context_snapshot ? 'review'
  AND (
    context_snapshot ? 'objectives'
    OR context_snapshot->'call' ? 'usedHelp'
    OR context_snapshot->'result' ?| ARRAY['passed', 'stars']
    OR context_snapshot->'review' ? 'encouragement'
  );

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
  AND context_snapshot->'screen' ? 'review'
  AND (
    context_snapshot->'screen' ? 'objectives'
    OR context_snapshot #> '{screen,call}' ? 'usedHelp'
    OR context_snapshot #> '{screen,result}' ?| ARRAY['passed', 'stars']
    OR context_snapshot #> '{screen,review}' ? 'encouragement'
  );

-- AlterTable
ALTER TABLE "language_conversations" DROP COLUMN "used_help",
ALTER COLUMN "spoke" SET NOT NULL,
ALTER COLUMN "spoke" SET DEFAULT false,
ALTER COLUMN "unit_evidence" SET NOT NULL,
ALTER COLUMN "unit_evidence" SET DEFAULT false;
