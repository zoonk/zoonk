-- A practice space holds no more by changing a row than by adding one, and no photo of a child either.
SET ROLE zoonk_schools_owner;

DROP POLICY school_records ON school_people;
DROP POLICY school_records_update ON school_people;
CREATE POLICY school_records ON school_people AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON school_people AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON person_notes AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK (area = 'notes' OR (SELECT current_setting('app.keeps_records')) = 'on');

RESET ROLE;

CREATE POLICY school_records_update ON school_keys AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK (kind = 'invitation' OR (SELECT current_setting('app.keeps_records')) = 'on');

-- How our team checked who signed, and which of us did, stays with our team.
REVOKE SELECT ON school_agreements FROM zoonk_schools;
GRANT SELECT (id, school_id, version, accepted_at, accepted_by_id, accepted_by_name, accepted_as, checked_at, refused_at, created_at, updated_at)
  ON school_agreements TO zoonk_schools;
