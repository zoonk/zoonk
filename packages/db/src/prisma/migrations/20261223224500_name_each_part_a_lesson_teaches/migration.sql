SET ROLE zoonk_schools_owner;

ALTER TABLE "curriculum_item_lessons" DROP COLUMN "part",
ADD COLUMN "parts" TEXT[];

RESET ROLE;
