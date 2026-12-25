SET ROLE zoonk_schools_owner;

ALTER TABLE "school_people" ADD COLUMN "home_address" text;

-- Where a child lives is one more thing a practice space never holds.
ALTER POLICY school_records ON school_people
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL AND home_address IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');
ALTER POLICY school_records_update ON school_people
  WITH CHECK ((birth_date IS NULL AND official_numbers IS NULL AND official_number_digest IS NULL AND photo_url IS NULL AND home_address IS NULL) OR (SELECT current_setting('app.keeps_records')) = 'on');

RESET ROLE;
