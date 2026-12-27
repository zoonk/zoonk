CREATE TABLE "shared_grades" (
	"answer" text NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"generated_at" timestamp(3) DEFAULT now() NOT NULL,
	"grade" jsonb NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"item_id" uuid,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"question_hash" text NOT NULL,
	"run_id" text NOT NULL,
	"step_id" uuid
);
CREATE UNIQUE INDEX "shared_grades_item_id_question_hash_answer_key" ON "shared_grades" ("item_id","question_hash","answer");
CREATE UNIQUE INDEX "shared_grades_step_id_question_hash_answer_key" ON "shared_grades" ("step_id","question_hash","answer");
ALTER TABLE "shared_grades" ADD CONSTRAINT "shared_grades_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shared_grades" ADD CONSTRAINT "shared_grades_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;