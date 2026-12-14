-- Accepted word-bank answers can now leave out a word native speakers drop, such as a subject
-- pronoun the verb already shows. The daily sweep writes every language lesson's orders again, and
-- each keeps its current orders until then.
WITH reowed AS (
  UPDATE lesson_sentences
  SET orders_owed_at = CURRENT_TIMESTAMP
  WHERE orders_owed_at IS NULL
  RETURNING lesson_id
)
UPDATE library_lessons
SET sentence_orders_attempts = 0
WHERE id IN (SELECT lesson_id FROM reowed);
