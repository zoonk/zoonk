-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StaffJobItemStatus" ADD VALUE 'clean';
ALTER TYPE "StaffJobItemStatus" ADD VALUE 'flagged';

-- AlterEnum
ALTER TYPE "StaffJobKind" ADD VALUE 'clip_audit';

-- AlterTable
ALTER TABLE "staff_jobs" ADD COLUMN     "reserved" INTEGER;
