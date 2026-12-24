-- A practice space holds no child's key. A board's opens what's on a wall, and names nobody.
DROP POLICY school_records ON school_keys;
DROP POLICY school_records_update ON school_keys;

CREATE POLICY school_records ON school_keys AS RESTRICTIVE FOR INSERT TO zoonk_schools
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on');
CREATE POLICY school_records_update ON school_keys AS RESTRICTIVE FOR UPDATE TO zoonk_schools USING (TRUE)
  WITH CHECK (kind IN ('board', 'invitation') OR (SELECT current_setting('app.keeps_records')) = 'on');
