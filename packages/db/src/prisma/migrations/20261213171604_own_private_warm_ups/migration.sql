-- AlterTable
ALTER TABLE "warm_ups" ADD COLUMN     "private_goal_id" UUID;

-- CreateIndex
CREATE INDEX "warm_ups_private_goal_id_idx" ON "warm_ups"("private_goal_id");

-- AddForeignKey
ALTER TABLE "warm_ups" ADD CONSTRAINT "warm_ups_private_goal_id_fkey" FOREIGN KEY ("private_goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
