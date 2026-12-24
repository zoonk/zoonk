SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "school_people" ADD COLUMN     "wants_signing" BOOLEAN NOT NULL DEFAULT false;

RESET ROLE;
