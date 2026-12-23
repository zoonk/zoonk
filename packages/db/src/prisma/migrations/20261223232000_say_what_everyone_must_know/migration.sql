SET ROLE zoonk_schools_owner;

ALTER TABLE "person_notes" ADD COLUMN "is_alert" BOOLEAN NOT NULL DEFAULT false;

-- A practice space holds no health note, so it holds no alert under another name either.
ALTER TABLE "person_notes" ADD CONSTRAINT "person_notes_alert_is_health" CHECK (NOT is_alert OR area = 'health');

CREATE INDEX "person_notes_alerts_idx" ON "person_notes"("person_id") WHERE (is_alert);

RESET ROLE;

-- A network lends its schools its agreement and its plan, and its office reads their records. So a school
-- joins only when both sides said yes, each through its own change, and neither can write it alone.
CREATE FUNCTION agree_to_join(school UUID, network UUID) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  side "SchoolSide";
  row schools%ROWTYPE;
BEGIN
  IF current_setting('app.school_id')::uuid = school THEN
    side := 'school';
  ELSIF current_setting('app.school_id')::uuid = network THEN
    side := 'network';
  ELSE
    RETURN 'notYours';
  END IF;

  SELECT * INTO row FROM schools WHERE id = school AND kind <> 'network' FOR UPDATE;

  IF row.id IS NULL OR NOT EXISTS (SELECT FROM schools WHERE id = network AND kind = 'network') THEN
    RETURN 'notFound';
  END IF;

  IF row.parent_id = network THEN
    RETURN 'joined';
  END IF;

  IF row.parent_id IS NOT NULL THEN
    RETURN 'inAnother';
  END IF;

  IF row.asked_parent_id = network AND row.asked_parent_by <> side THEN
    UPDATE schools SET parent_id = network, asked_parent_id = NULL, asked_parent_by = NULL, updated_at = now() WHERE id = school;
    RETURN 'joined';
  END IF;

  -- A network's ask never takes the place of the school's own to another one.
  IF side = 'network' AND row.asked_parent_by = 'school' THEN
    RETURN 'inAnother';
  END IF;

  UPDATE schools SET asked_parent_id = network, asked_parent_by = side, updated_at = now() WHERE id = school;
  RETURN 'asked';
END $$;

-- Either side ends it alone, and takes back or turns down an ask the same way.
CREATE FUNCTION leave_network(school UUID) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  mine UUID := current_setting('app.school_id')::uuid;
BEGIN
  UPDATE schools SET
    parent_id = CASE WHEN id = mine OR parent_id = mine THEN NULL ELSE parent_id END,
    asked_parent_by = CASE WHEN id = mine OR asked_parent_id = mine THEN NULL ELSE asked_parent_by END,
    asked_parent_id = CASE WHEN id = mine OR asked_parent_id = mine THEN NULL ELSE asked_parent_id END,
    updated_at = now()
  WHERE id = school AND (id = mine OR parent_id = mine OR asked_parent_id = mine);
  RETURN FOUND;
END $$;

REVOKE EXECUTE ON FUNCTION agree_to_join(UUID, UUID), leave_network(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION agree_to_join(UUID, UUID), leave_network(UUID) TO zoonk_schools;
