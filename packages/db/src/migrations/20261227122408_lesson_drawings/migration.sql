CREATE TABLE "lesson_drawings" (
	"book" jsonb NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"generated_at" timestamp(3) NOT NULL,
	"icons" jsonb DEFAULT '{}' NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"lesson_id" uuid NOT NULL,
	"model" text NOT NULL,
	"program" text NOT NULL,
	"prompt_version" text NOT NULL,
	"run_id" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "lesson_drawings_lesson_id_idx" ON "lesson_drawings" ("lesson_id");--> statement-breakpoint
ALTER TABLE "lesson_drawings" ADD CONSTRAINT "lesson_drawings_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "library_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;