SET ROLE zoonk_schools_owner;

DROP INDEX "contacts_school_id_address_idx";
CREATE INDEX "contacts_address_school_id_idx" ON "contacts"("address", "school_id");

-- A family that types the phone or email their school has comes with no school. The ordinary connection can't
-- open a school's contacts, so this says only which schools have that very address, and never whose it is.
CREATE FUNCTION find_schools_with_address(typed TEXT) RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT school_id FROM contacts WHERE address = typed;
$$;

REVOKE EXECUTE ON FUNCTION find_schools_with_address(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_schools_with_address(TEXT) TO SESSION_USER;

RESET ROLE;
