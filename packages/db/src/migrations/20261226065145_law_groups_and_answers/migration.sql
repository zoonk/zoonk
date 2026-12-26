ALTER TABLE "teams_assignments" ADD COLUMN "law_group" text;

-- What companies said of themselves keeps what it still means. An answer whose question now asks something else is
-- left out of both lists, so it's asked again.
CREATE FUNCTION pg_temp.new_activities(old text[]) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(array_agg(DISTINCT activity), '{}')
  FROM unnest(old) AS kind
  CROSS JOIN LATERAL unnest(CASE kind
    WHEN 'foodService' THEN ARRAY['food']
    WHEN 'construction' THEN ARRAY['buildingWork']
    WHEN 'heights' THEN ARRAY['couldFall', 'heightsOver2Meters']
    WHEN 'cleaning' THEN ARRAY[]::text[]
    ELSE ARRAY[kind]
  END) AS activity
$$;

CREATE FUNCTION pg_temp.said_no(old text[]) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(jsonb_agg(activity), '[]'::jsonb)
  FROM (VALUES
    ('accountsOrHomes', ARRAY['accountsOrHomes']),
    ('alcohol', ARRAY['alcohol', 'restaurantOrBar', 'nightlife', 'hotel']),
    ('callCenter', ARRAY['callCenter']),
    ('chemicals', ARRAY['chemicals', 'cleaning']),
    ('children', ARRAY['children']),
    ('cleansBuildings', ARRAY['cleaning']),
    ('consumerFinance', ARRAY['consumerFinance']),
    ('dangerousGoods', ARRAY['dangerousGoods']),
    ('electricity', ARRAY['electricity']),
    ('food', ARRAY['foodService', 'restaurantOrBar', 'hotel']),
    ('forklifts', ARRAY['forklifts', 'warehouse']),
    ('fuel', ARRAY['fuel']),
    ('guards', ARRAY['cleaning']),
    ('healthCare', ARRAY['healthCare']),
    ('heat', ARRAY['heat']),
    ('heightsOver2Meters', ARRAY['heights', 'construction']),
    ('hotel', ARRAY['hotel']),
    ('lifting', ARRAY['lifting', 'warehouse']),
    ('machines', ARRAY['machines']),
    ('nightlife', ARRAY['nightlife']),
    ('office', ARRAY['office']),
    ('protectiveEquipment', ARRAY['protectiveEquipment']),
    ('restaurantOrBar', ARRAY['restaurantOrBar']),
    ('retail', ARRAY['retail', 'cleaning']),
    ('selfServiceStore', ARRAY['selfServiceStore']),
    ('warehouse', ARRAY['warehouse'])
  ) AS known(activity, unless)
  WHERE NOT old && unless
$$;

UPDATE "teams_companies" SET
  "law_facts" = jsonb_strip_nulls(jsonb_build_object(
    'counts', jsonb_strip_nulls(jsonb_build_object(
      'inState', "law_facts" -> 'people' -> 'region',
      'inWorkplace', "law_facts" -> 'people' -> 'workplace'
    )),
    'is', (coalesce("law_facts" -> 'company', '{}'::jsonb) - 'farFromHospital')
      || CASE "law_facts" -> 'company' ->> 'farFromHospital'
        WHEN 'true' THEN '{"helpNearby": false}'::jsonb
        ELSE '{}'::jsonb
      END,
    'not', CASE
      WHEN cardinality("work") > 0 OR "law_facts" ->> 'saidWork' = 'true' THEN pg_temp.said_no("work")
      ELSE '[]'::jsonb
    END,
    'riskGrade', "law_facts" -> 'riskGrade',
    'skipped', '[]'::jsonb
  )),
  "work" = pg_temp.new_activities("work");
