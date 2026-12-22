/*
  Warnings:

  - You are about to drop the column `learning_needs` on the `user_learning_profiles` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "user_learning_profiles" DROP COLUMN "learning_needs";

-- DropEnum
DROP TYPE "LearningNeed";
