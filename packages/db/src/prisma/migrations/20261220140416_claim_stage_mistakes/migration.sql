-- AlterTable
ALTER TABLE "study_session_blocks" ADD COLUMN     "mistakes_plan_id" UUID,
ADD COLUMN     "mistakes_stage" SMALLINT;

-- CreateIndex
CREATE UNIQUE INDEX "study_session_blocks_mistakes_plan_id_mistakes_stage_key" ON "study_session_blocks"("mistakes_plan_id", "mistakes_stage");
