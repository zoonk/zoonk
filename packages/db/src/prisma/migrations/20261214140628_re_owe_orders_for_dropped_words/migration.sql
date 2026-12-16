-- Accepted word-bank answers can now leave out a word native speakers drop, such as a subject
-- pronoun the verb already shows, or use a distractor that also fits. The daily sweep writes every
-- language lesson's answers again, keeping the ones it accepts now, and open mistakes those answers
-- now accept leave the notebook.
WITH reowed AS (
  UPDATE lesson_sentences
  SET orders_owed_at = CURRENT_TIMESTAMP
  WHERE orders_owed_at IS NULL
  RETURNING lesson_id
)
UPDATE library_lessons
SET sentence_orders_attempts = 0
WHERE id IN (SELECT lesson_id FROM reowed);
