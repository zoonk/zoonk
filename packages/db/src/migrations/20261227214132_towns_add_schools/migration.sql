CREATE TABLE "school_town_asks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"school_id" uuid NOT NULL,
	"town_id" uuid NOT NULL,
	"asked_at" timestamp(3) DEFAULT now() NOT NULL,
	"asked_by_name" text NOT NULL,
	"refused_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
ALTER TABLE "school_town_asks" ENABLE ROW LEVEL SECURITY;
CREATE INDEX "school_town_asks_town_id_idx" ON "school_town_asks" ("town_id");
CREATE UNIQUE INDEX "school_town_asks_school_id_town_id_key" ON "school_town_asks" ("school_id","town_id");
ALTER TABLE "school_town_asks" ADD CONSTRAINT "school_town_asks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_town_asks" ADD CONSTRAINT "school_town_asks_town_id_fkey" FOREIGN KEY ("town_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The school and the town see an ask. Only a town our team confirmed asks, and only for itself. What becomes of it is
-- the school's: the town can't delete one to ask again.
CREATE POLICY school_read ON school_town_asks FOR SELECT TO zoonk_schools
  USING (school_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[])
    OR town_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
CREATE POLICY school_insert ON school_town_asks FOR INSERT TO zoonk_schools
  WITH CHECK ((town_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NULL
      AND EXISTS (SELECT 1 FROM schools town
        WHERE town.id = town_id AND town.kind = 'network' AND town.confirmed_at IS NOT NULL))
    OR (school_id = (SELECT current_setting('app.school_id')::uuid) AND refused_at IS NOT NULL));
CREATE POLICY school_update ON school_town_asks FOR UPDATE TO zoonk_schools
  USING (school_id = (SELECT current_setting('app.school_id')::uuid))
  WITH CHECK (school_id = (SELECT current_setting('app.school_id')::uuid));
CREATE POLICY school_delete ON school_town_asks FOR DELETE TO zoonk_schools
  USING (school_id = (SELECT current_setting('app.school_id')::uuid));
GRANT SELECT, INSERT, DELETE, UPDATE (refused_at, updated_at) ON school_town_asks TO zoonk_schools;
