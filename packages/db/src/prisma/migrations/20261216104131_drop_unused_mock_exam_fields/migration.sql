/*
  Warnings:

  - You are about to drop the column `hand_in_claimed_at` on the `mock_exams` table. All the data in the column will be lost.
  - You are about to drop the column `preparation_after` on the `mock_exams` table. All the data in the column will be lost.
  - You are about to drop the column `preparation_before` on the `mock_exams` table. All the data in the column will be lost.
  - You are about to drop the column `settled_reached` on the `mock_exams` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "mock_exams" DROP COLUMN "hand_in_claimed_at",
DROP COLUMN "preparation_after",
DROP COLUMN "preparation_before",
DROP COLUMN "settled_reached";
