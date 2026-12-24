SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "school_people" ADD COLUMN     "buddy_kind" "BuddyKind",
ADD COLUMN     "buddy_name" VARCHAR(24);

RESET ROLE;
