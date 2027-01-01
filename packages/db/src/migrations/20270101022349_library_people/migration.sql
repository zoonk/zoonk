-- The people a lesson's drawing can show, each somebody else. Their files are Main's own (`public/lesson-icons`), which
-- `toLessonIcon` completes.
INSERT INTO "lesson_icons" ("name", "url", "small_url", "status", "style_version", "run_id") VALUES
  ('bald man with glasses', '/lesson-icons/bald-man-with-glasses-256.webp', '/lesson-icons/bald-man-with-glasses-96.webp', 'completed', 3, 'people'),
  ('man with beard', '/lesson-icons/man-with-beard-256.webp', '/lesson-icons/man-with-beard-96.webp', 'completed', 3, 'people'),
  ('man with black beard', '/lesson-icons/man-with-black-beard-256.webp', '/lesson-icons/man-with-black-beard-96.webp', 'completed', 3, 'people'),
  ('man with brown hair', '/lesson-icons/man-with-brown-hair-256.webp', '/lesson-icons/man-with-brown-hair-96.webp', 'completed', 3, 'people'),
  ('man with short hair', '/lesson-icons/man-with-short-hair-256.webp', '/lesson-icons/man-with-short-hair-96.webp', 'completed', 3, 'people'),
  ('old man with beard', '/lesson-icons/old-man-with-beard-256.webp', '/lesson-icons/old-man-with-beard-96.webp', 'completed', 3, 'people'),
  ('old woman with glasses', '/lesson-icons/old-woman-with-glasses-256.webp', '/lesson-icons/old-woman-with-glasses-96.webp', 'completed', 3, 'people'),
  ('woman with afro', '/lesson-icons/woman-with-afro-256.webp', '/lesson-icons/woman-with-afro-96.webp', 'completed', 3, 'people'),
  ('woman with blond hair', '/lesson-icons/woman-with-blond-hair-256.webp', '/lesson-icons/woman-with-blond-hair-96.webp', 'completed', 3, 'people'),
  ('woman with bob haircut', '/lesson-icons/woman-with-bob-haircut-256.webp', '/lesson-icons/woman-with-bob-haircut-96.webp', 'completed', 3, 'people'),
  ('woman with braids', '/lesson-icons/woman-with-braids-256.webp', '/lesson-icons/woman-with-braids-96.webp', 'completed', 3, 'people'),
  ('woman with hair bun', '/lesson-icons/woman-with-hair-bun-256.webp', '/lesson-icons/woman-with-hair-bun-96.webp', 'completed', 3, 'people'),
  ('woman with headscarf', '/lesson-icons/woman-with-headscarf-256.webp', '/lesson-icons/woman-with-headscarf-96.webp', 'completed', 3, 'people'),
  ('woman with long hair', '/lesson-icons/woman-with-long-hair-256.webp', '/lesson-icons/woman-with-long-hair-96.webp', 'completed', 3, 'people'),
  ('woman with red curls', '/lesson-icons/woman-with-red-curls-256.webp', '/lesson-icons/woman-with-red-curls-96.webp', 'completed', 3, 'people'),
  ('man with curly hair', '/lesson-icons/man-with-curly-hair-256.webp', '/lesson-icons/man-with-curly-hair-96.webp', 'completed', 3, 'people'),
  ('man with gray hair', '/lesson-icons/man-with-gray-hair-256.webp', '/lesson-icons/man-with-gray-hair-96.webp', 'completed', 3, 'people'),
  ('man with mustache', '/lesson-icons/man-with-mustache-256.webp', '/lesson-icons/man-with-mustache-96.webp', 'completed', 3, 'people'),
  ('old woman with bun', '/lesson-icons/old-woman-with-bun-256.webp', '/lesson-icons/old-woman-with-bun-96.webp', 'completed', 3, 'people')
ON CONFLICT ("name") DO NOTHING;
