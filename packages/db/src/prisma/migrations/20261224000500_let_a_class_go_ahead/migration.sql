SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "class_subjects" ADD COLUMN     "may_go_ahead" BOOLEAN NOT NULL DEFAULT false;

RESET ROLE;
