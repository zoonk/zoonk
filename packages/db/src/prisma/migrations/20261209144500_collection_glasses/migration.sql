BEGIN;

ALTER TYPE "BuddyGlasses" ADD VALUE 'diamond';
ALTER TYPE "BuddyGlasses" ADD VALUE 'heart';
ALTER TYPE "BuddyGlasses" ADD VALUE 'shutter';
ALTER TYPE "BuddyGlasses" ADD VALUE 'half_moon';
ALTER TYPE "BuddyGlasses" ADD VALUE 'goggles';
ALTER TYPE "BuddyGlasses" ADD VALUE 'hexagon';
ALTER TYPE "BuddyGlasses" ADD VALUE 'flip_up';

WITH boss_wins AS (
  SELECT user_id, lesson_kind, ended_at
  FROM learning_events
  WHERE kind = 'checkpoint' AND ended_at IS NOT NULL
    AND lesson_kind IN ('boss', 'finalBoss')
    AND correct_answers >= ceil((correct_answers + incorrect_answers) * 0.7)
), numbered_capsules AS (
  SELECT user_id, COALESCE(ended_at, started_at) AS earned_at,
    row_number() OVER (PARTITION BY user_id ORDER BY COALESCE(ended_at, started_at), id) AS position
  FROM learning_events
  WHERE kind = 'review' AND lesson_kind = 'capsule'
), meal_days AS (
  SELECT user_id, local_date, min(full_meal_at) AS full_meal_at
  FROM study_sessions
  WHERE full_meal_at IS NOT NULL
  GROUP BY user_id, local_date
), numbered_meals AS (
  SELECT user_id, full_meal_at,
    row_number() OVER (PARTITION BY user_id ORDER BY full_meal_at, local_date) AS position
  FROM meal_days
), proofs AS (
  SELECT user_id, 'star' AS key, min(ended_at) AS earned_at FROM boss_wins GROUP BY user_id
  UNION ALL
  SELECT user_id, 'monocle', min(ended_at) FROM boss_wins
  WHERE lesson_kind = 'finalBoss' GROUP BY user_id
  UNION ALL
  SELECT user_id, 'aviator', min(ended_at) FROM learning_events
  WHERE kind = 'checkpoint' AND ended_at IS NOT NULL AND (
    lesson_kind = 'weeklyTrickster'
    OR (lesson_kind = 'weeklyChallenge' AND content_ids ->> 'conversationId' IS NULL)
  ) GROUP BY user_id
  UNION ALL
  SELECT user_id, 'catEye', full_meal_at FROM numbered_meals WHERE position = 7
  UNION ALL
  SELECT user_id, 'retro', earned_at FROM numbered_capsules WHERE position = 50
  UNION ALL
  SELECT t.user_id, 'diamond', min(q.created_at)
  FROM lesson_questions q JOIN lesson_question_threads t ON t.id = q.thread_id GROUP BY t.user_id
  UNION ALL
  SELECT user_id, 'heart', min(ended_at) FROM language_conversations
  WHERE status = 'completed' AND ended_at IS NOT NULL GROUP BY user_id
  UNION ALL
  SELECT user_id, 'shutter', min(ended_at) FROM learning_events
  WHERE kind = 'review' AND lesson_kind = 'pronunciationReview' AND ended_at IS NOT NULL GROUP BY user_id
  UNION ALL
  SELECT s.user_id, 'halfMoon', min(COALESCE(b.completed_at, b.updated_at))
  FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
  WHERE b.kind = 'produce' AND b.status = 'completed' GROUP BY s.user_id
  UNION ALL
  SELECT user_id, 'goggles', min(finished_at) FROM mock_exams
  WHERE status = 'finished' AND finished_at IS NOT NULL GROUP BY user_id
  UNION ALL
  SELECT user_id, 'hexagon', min(created_at) FROM saved_mind_maps GROUP BY user_id
  UNION ALL
  SELECT user_id, 'flipUp', min(answered_at) FROM attempts
  WHERE CASE WHEN jsonb_typeof(answer -> 'fixedMistakeIds') = 'array'
    THEN jsonb_array_length(answer -> 'fixedMistakeIds') > 0 ELSE false END
  GROUP BY user_id
)
INSERT INTO milestones (user_id, kind, key, earned_at, shown_at)
SELECT user_id, 'glasses', key, earned_at, earned_at FROM proofs
ON CONFLICT (user_id, kind, key) DO NOTHING;

COMMIT;
