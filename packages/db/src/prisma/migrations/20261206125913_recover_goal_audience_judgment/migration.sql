/*
  Warnings:

  - You are about to drop the column `audience_judged_at` on the `goals` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "goals" DROP COLUMN "audience_judged_at",
ALTER COLUMN "audience_claim_id" SET DATA TYPE TEXT;
