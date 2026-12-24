SET ROLE zoonk_schools_owner;

-- AlterTable
ALTER TABLE "school_messages" ADD COLUMN     "undo_until" TIMESTAMP(3);

RESET ROLE;
