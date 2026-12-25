-- A learner who hears a sentence and builds its translation can now leave out words the translation
-- only used to spell something out, such as "número de" in "Qual é seu número de telefone?". The
-- daily sweep writes every language lesson's answers again, keeping the ones it accepts now, and
-- open mistakes those answers now accept leave the notebook.
WITH reowed AS (
  UPDATE lesson_sentences
  SET orders_owed_at = CURRENT_TIMESTAMP
  WHERE orders_owed_at IS NULL
  RETURNING lesson_id
)
UPDATE library_lessons
SET sentence_orders_attempts = 0
WHERE id IN (SELECT lesson_id FROM reowed);
