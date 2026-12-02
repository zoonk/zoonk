/*
  Warnings:

  - You are about to drop the column `interactive_completed` on the `daily_progress` table. All the data in the column will be lost.
  - You are about to drop the column `static_completed` on the `daily_progress` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "daily_progress" DROP COLUMN "interactive_completed",
DROP COLUMN "static_completed";
