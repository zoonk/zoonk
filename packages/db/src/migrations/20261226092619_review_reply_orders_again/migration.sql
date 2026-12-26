-- The answers a chat reply accepts are now reviewed with the cue that asks for it, so "Dank u" no
-- longer passes for "Dank je" when the cue asks for the informal one. The daily sweep reviews every
-- reply's saved answers again.
WITH reowed AS (
  UPDATE lesson_sentences
  SET orders_owed_at = CURRENT_TIMESTAMP
  WHERE orders_owed_at IS NULL
    AND cardinality(other_sentence_orders) > 0
    AND EXISTS (
      SELECT 1
      FROM library_steps
      WHERE library_steps.lesson_id = lesson_sentences.lesson_id
        AND library_steps.sentence_id = lesson_sentences.sentence_id
        AND library_steps.kind = 'reply'
        AND library_steps.retired_at IS NULL
        AND NOT library_steps.staged
    )
  RETURNING lesson_id
)
UPDATE library_lessons
SET sentence_orders_attempts = 0
WHERE id IN (SELECT lesson_id FROM reowed);
