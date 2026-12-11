-- AlterTable
ALTER TABLE "code_runs" ADD COLUMN     "input" TEXT[] DEFAULT ARRAY[]::TEXT[];
