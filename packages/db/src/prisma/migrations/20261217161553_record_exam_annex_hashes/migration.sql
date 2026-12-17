-- A re-read merges with the stored reading only when the notice and every document read beside it
-- are unchanged, so each reading records the hash of each document after the notice. Stored readings
-- take the hash their documents have now, which is the one they were read at unless a document
-- changed without a re-read.
UPDATE "exam_blueprints" AS "b"
SET "edition" = jsonb_set(
  "b"."edition",
  '{annexHashes}',
  COALESCE(
    (
      SELECT jsonb_object_agg("s"."id"::text, "s"."content_hash")
      FROM jsonb_array_elements_text("b"."edition" -> 'sourceIds') WITH ORDINALITY AS "d"("id", "place")
      JOIN "sources" AS "s" ON "s"."id"::text = "d"."id"
      WHERE "d"."place" > 1
    ),
    '{}'::jsonb
  )
)
WHERE jsonb_typeof("b"."edition" -> 'sourceIds') = 'array'
  AND NOT "b"."edition" ? 'annexHashes';
