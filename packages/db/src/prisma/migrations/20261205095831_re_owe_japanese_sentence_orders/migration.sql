-- Japanese word tiles stopped cutting verb endings into kana. The daily sweep writes these
-- lessons' word orders again from the new tiles and voices the tiles that have no clip yet.
WITH reowed AS (
  UPDATE lesson_sentences
  SET orders_owed_at = CURRENT_TIMESTAMP
  WHERE orders_owed_at IS NULL
    AND lesson_id IN (SELECT id FROM library_lessons WHERE target_language = 'ja')
  RETURNING lesson_id
)
UPDATE library_lessons
SET sentence_orders_attempts = 0
WHERE id IN (SELECT lesson_id FROM reowed);
