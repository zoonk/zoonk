-- CreateEnum
CREATE TYPE "SkillMainMode" AS ENUM ('spoken_interaction', 'listening', 'reading', 'writing');

-- AlterTable
ALTER TABLE "skills" ADD COLUMN     "main_mode" "SkillMainMode";

-- Skills tagged with a level before modes existed get the full count of tries at their mode.
UPDATE "skills" SET "cefr_attempts" = 0 WHERE "cefr_level" IS NOT NULL AND "cefr_attempts" > 0;
