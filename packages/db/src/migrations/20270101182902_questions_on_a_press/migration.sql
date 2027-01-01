ALTER TYPE "ContentPiece" ADD VALUE 'questions' BEFORE 'topicLesson';--> statement-breakpoint
ALTER TABLE "content_writings" ADD COLUMN "set" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "content_writings" ADD COLUMN "questions" smallint;--> statement-breakpoint
DROP INDEX "content_writings_piece_key";--> statement-breakpoint
CREATE UNIQUE INDEX "content_writings_piece_key" ON "content_writings" ("item_id","piece","language","stage","set") NULLS NOT DISTINCT;