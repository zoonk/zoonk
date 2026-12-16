-- A short writing exercise asked for its length in its words ("in up to five lines") and stored no
-- line limit, so the screen counted words. New ones store the limit; the ones already written get
-- the number of lines their question asks for.
WITH stated AS (
  SELECT
    "id",
    lower((regexp_match("content"->>'question', '\m(\d+|one|two|three|four|five|six|seven|eight|nine|ten|uma|duas|tres|três|quatro|cinco|seis|sete|oito|nove|dez)\s+(lines|linhas)\M', 'i'))[1]) AS "count"
  FROM "items"
  WHERE "format" = 'essay'
    AND "content"->'writing'->>'unit' = 'drill'
    AND jsonb_typeof("content"->'writing'->'lines') = 'null'
),
limits AS (
  SELECT
    "id",
    CASE "count"
      WHEN 'one' THEN 1 WHEN 'uma' THEN 1
      WHEN 'two' THEN 2 WHEN 'duas' THEN 2
      WHEN 'three' THEN 3 WHEN 'tres' THEN 3 WHEN 'três' THEN 3
      WHEN 'four' THEN 4 WHEN 'quatro' THEN 4
      WHEN 'five' THEN 5 WHEN 'cinco' THEN 5
      WHEN 'six' THEN 6 WHEN 'seis' THEN 6
      WHEN 'seven' THEN 7 WHEN 'sete' THEN 7
      WHEN 'eight' THEN 8 WHEN 'oito' THEN 8
      WHEN 'nine' THEN 9 WHEN 'nove' THEN 9
      WHEN 'ten' THEN 10 WHEN 'dez' THEN 10
      ELSE "count"::int
    END AS "lines"
  FROM stated
  WHERE "count" IS NOT NULL
)
UPDATE "items"
SET "content" = jsonb_set("items"."content", '{writing,lines}', to_jsonb(limits."lines"))
FROM limits
WHERE "items"."id" = limits."id"
  AND limits."lines" > 0;
