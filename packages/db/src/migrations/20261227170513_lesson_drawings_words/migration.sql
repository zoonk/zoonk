-- No release has written a drawing yet; one made while this was built has no words to fix it from.
DELETE FROM "lesson_drawings";
ALTER TABLE "lesson_drawings" ADD COLUMN "looked_at" timestamp(3);
ALTER TABLE "lesson_drawings" ADD COLUMN "parts" jsonb;
ALTER TABLE "lesson_drawings" ADD COLUMN "words" jsonb NOT NULL;
