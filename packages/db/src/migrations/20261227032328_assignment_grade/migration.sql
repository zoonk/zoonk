SET ROLE zoonk_schools_owner;
ALTER TABLE "assignments" ADD COLUMN "grade_key" text;
RESET ROLE;
