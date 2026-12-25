-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'remove_files';

-- AlterTable
ALTER TABLE "teams_companies" ADD COLUMN     "files_to_remove" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "teams_proofs" ADD COLUMN     "is_end_given" BOOLEAN NOT NULL DEFAULT false;
