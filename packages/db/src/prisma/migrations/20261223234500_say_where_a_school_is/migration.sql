ALTER TABLE "schools" ADD COLUMN "town" TEXT;

GRANT UPDATE (town) ON schools TO zoonk_schools;

SET ROLE zoonk_schools_owner;

-- A practice space reaches its staff, to invite them, and never a student or a family.
CREATE POLICY school_records ON contacts AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR EXISTS (SELECT 1 FROM school_roles WHERE school_roles.person_id = contacts.person_id));
CREATE POLICY school_records_update ON contacts AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK ((SELECT current_setting('app.keeps_records')) = 'on'
    OR EXISTS (SELECT 1 FROM school_roles WHERE school_roles.person_id = contacts.person_id));

RESET ROLE;
