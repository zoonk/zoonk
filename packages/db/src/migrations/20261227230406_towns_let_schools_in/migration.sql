ALTER TABLE "school_keys" ADD COLUMN "emailed_at" timestamp(3);
ALTER TABLE "school_town_asks" ADD COLUMN "accepted_by_id" uuid;
ALTER TABLE "schools" ADD COLUMN "days_after_town_at" timestamp(3);
ALTER TABLE "schools" ADD COLUMN "invites_emailed" integer DEFAULT 0 NOT NULL;

-- Only the school says yes, so a town never writes an ask that has one.
DROP POLICY school_insert ON school_town_asks;
CREATE POLICY school_insert ON school_town_asks FOR INSERT TO zoonk_schools
  WITH CHECK (accepted_by_id IS NULL AND ((town_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NULL
      AND EXISTS (SELECT 1 FROM schools town
        WHERE town.id = town_id AND town.kind = 'network' AND town.confirmed_at IS NOT NULL))
    OR (school_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NOT NULL)));
GRANT UPDATE (accepted_by_id) ON school_town_asks TO zoonk_schools;
