/*
  Warnings:

  - You are about to drop the column `goal_id` on the `brand_charges` table. All the data in the column will be lost.
  - You are about to drop the column `user_id` on the `brand_charges` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "brand_charges" DROP COLUMN "goal_id",
DROP COLUMN "user_id";

-- CreateIndex
CREATE INDEX "brand_holds_user_id_idx" ON "brand_holds"("user_id");
