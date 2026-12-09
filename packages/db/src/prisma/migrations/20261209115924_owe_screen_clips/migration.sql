-- AlterTable
ALTER TABLE "library_steps" ADD COLUMN     "clip_failures" SMALLINT NOT NULL DEFAULT 0,
ADD COLUMN     "clips_owed_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "library_steps_clips_owed_at_idx" ON "library_steps"("clips_owed_at");

-- Dialogues already published were voiced only when a learner tapped a line.
UPDATE "library_steps" SET "clips_owed_at" = now()
WHERE "kind" = 'activity'
  AND "retired_at" IS NULL
  AND "content"->>'template' = 'dialogueSimulator';
