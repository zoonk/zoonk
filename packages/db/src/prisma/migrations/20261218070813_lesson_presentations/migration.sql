-- AlterTable
ALTER TABLE "goal_lenses" ADD COLUMN     "form_evidence" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "step_presentations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "step_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "content" JSONB,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "step_presentations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "step_presentations_step_id_key_key" ON "step_presentations"("step_id", "key");

-- AddForeignKey
ALTER TABLE "step_presentations" ADD CONSTRAINT "step_presentations_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "library_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
