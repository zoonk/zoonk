-- AlterTable
ALTER TABLE "library_steps" ADD COLUMN     "picture_redraws" SMALLINT NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "library_steps_picture_removed_at_idx" ON "library_steps"("picture_removed_at");
