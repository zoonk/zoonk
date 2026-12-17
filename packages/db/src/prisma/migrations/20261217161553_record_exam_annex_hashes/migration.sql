-- A re-read merges with the stored reading only when the notice and every document read beside it
-- are unchanged, so each reading records the hash of each document after the notice. A stored
-- reading takes its documents' current hashes only when none of them was touched since it was read;
-- otherwise its documents stay unknown and its next re-read takes nothing from it unchecked.
WITH "known" AS (
  SELECT
    "b"."id",
    COALESCE(jsonb_object_agg("s"."id"::text, "s"."content_hash") FILTER (WHERE "s"."id" IS NOT NULL), '{}'::jsonb) AS "hashes"
  FROM "exam_blueprints" AS "b"
  LEFT JOIN LATERAL jsonb_array_elements_text("b"."edition" -> 'sourceIds') WITH ORDINALITY AS "d"("id", "place")
    ON "d"."place" > 1
  LEFT JOIN "sources" AS "s" ON "s"."id"::text = "d"."id"
  WHERE jsonb_typeof("b"."edition" -> 'sourceIds') = 'array'
    AND NOT "b"."edition" ? 'annexHashes'
  GROUP BY "b"."id"
  HAVING bool_and("d"."id" IS NULL OR ("s"."id" IS NOT NULL AND "s"."updated_at" <= "b"."generated_at"))
)
UPDATE "exam_blueprints" AS "b"
SET "edition" = jsonb_set("b"."edition", '{annexHashes}', "known"."hashes")
FROM "known"
WHERE "b"."id" = "known"."id";
