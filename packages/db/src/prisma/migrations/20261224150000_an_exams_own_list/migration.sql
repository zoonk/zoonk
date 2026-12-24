SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "curriculum_frameworks" ADD COLUMN     "is_exam" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "curriculum_items" ADD COLUMN     "covers" TEXT[] DEFAULT ARRAY[]::TEXT[];

RESET ROLE;
