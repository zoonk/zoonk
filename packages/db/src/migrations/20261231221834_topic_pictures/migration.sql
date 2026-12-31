SET ROLE zoonk_schools_owner;
ALTER TABLE "curriculum_items" ADD COLUMN "picture" text;
RESET ROLE;
