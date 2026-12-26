-- A proof never changes. It goes once its day passed or when it had none, with a list taken back on the day it was
-- added, by the company's calendar, or with the whole company.
CREATE OR REPLACE FUNCTION keep_teams_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND (
    OLD.keep_until IS NULL
    OR OLD.keep_until < (now() AT TIME ZONE 'UTC')::date
    OR EXISTS (
      SELECT 1
      FROM teams_imports list
      JOIN teams_companies company ON company.organization_id = list.organization_id
      WHERE list.id = OLD.import_id
        AND list.organization_id = OLD.organization_id
        AND (list.applied_at AT TIME ZONE 'UTC' AT TIME ZONE company.time_zone)::date
          = (now() AT TIME ZONE company.time_zone)::date
    )
    OR NOT EXISTS (SELECT 1 FROM teams_companies WHERE organization_id = OLD.organization_id)
  ) THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'A proof of training is kept as it is until %: %', OLD.keep_until, OLD.id;
END
$$;
