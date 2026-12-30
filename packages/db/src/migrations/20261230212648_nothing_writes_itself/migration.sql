ALTER TABLE "academy_courses" DROP CONSTRAINT "academy_courses_asked_id_fkey";
ALTER TABLE "onboarding_drafts" DROP CONSTRAINT "onboarding_drafts_brand_hold_id_fkey";
DROP INDEX "academy_courses_asked_id_idx";
ALTER TABLE "academy_courses" ALTER COLUMN "line" DROP NOT NULL;
ALTER TABLE "academy_courses" ALTER COLUMN "plan" DROP NOT NULL;
ALTER TABLE "brand_pages" ALTER COLUMN "example" DROP NOT NULL;

-- Every course on a company's page was written from its website before anyone asked. People who
-- started one keep it, and what customers asked waits for a lesson again.
UPDATE "courses" course SET "archived_at" = now()
FROM "academy_courses" placed
WHERE placed."course_id" = course."id" AND course."archived_at" IS NULL;

UPDATE "brand_problems" problem SET "course_id" = NULL
FROM "academy_courses" placed
WHERE placed."course_id" = problem."course_id";

DELETE FROM "follow_ups" WHERE "kind" = 'write_academy';

-- A company that took its page and never pressed to have its courses written has a page now.
INSERT INTO "brand_pages" ("organization_id", "language", "line", "example")
SELECT site."organization_id", COALESCE(site."languages"[1], 'en'), company."description", ''
FROM "brand_sites" site JOIN "organizations" company ON company."id" = site."organization_id"
WHERE site."state" = 'found' AND site."claimed_at" IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO "product_words" ("product_id", "language", "line")
SELECT product."id", COALESCE(site."languages"[1], 'en'), product."description"
FROM "brand_sites" site JOIN "products" product ON product."organization_id" = site."organization_id"
WHERE site."state" = 'found' AND site."claimed_at" IS NOT NULL
  AND product."archived_at" IS NULL AND product."description" <> ''
ON CONFLICT DO NOTHING;

UPDATE "brand_sites" SET "state" = 'draft' WHERE "state" = 'found' AND "claimed_at" IS NOT NULL;

-- Changes to what people do with a product, and to its longer text, which no page has anymore.
UPDATE "content_fixes" fix SET "changes" = kept."changes"
FROM (
  SELECT old."id", COALESCE(
    jsonb_agg(
      CASE WHEN change->>'model' = 'ProductWord' THEN jsonb_set(change, '{fields}', (
        SELECT jsonb_agg(field || jsonb_build_object(
          'after', CASE WHEN jsonb_typeof(field->'after') = 'object' THEN (field->'after') - 'about' ELSE field->'after' END,
          'before', CASE WHEN jsonb_typeof(field->'before') = 'object' THEN (field->'before') - 'about' ELSE field->'before' END
        ) ORDER BY field_place)
        FROM jsonb_array_elements(change->'fields') WITH ORDINALITY AS said (field, field_place)
      ))
      WHEN change->>'model' = 'Product' AND jsonb_typeof(change->'row'->'words') = 'object'
        AND change->'row'->'words' <> '{}'
      THEN jsonb_set(change, '{row,words}', (
        SELECT jsonb_object_agg(language, words - 'about')
        FROM jsonb_each(change->'row'->'words') AS said (language, words)
      )) ELSE change END
      ORDER BY place
    ) FILTER (WHERE change->>'model' <> 'ProductUse' AND change->>'op' <> 'setUses'),
    '[]'
  ) AS "changes"
  FROM "content_fixes" old,
    jsonb_array_elements(old."changes") WITH ORDINALITY AS listed (change, place)
  WHERE old."changes" @> '[{"model": "ProductUse"}]' OR old."changes" @> '[{"op": "setUses"}]'
    OR old."changes" @> '[{"model": "ProductWord"}]'
    OR old."changes" @> '[{"model": "Product", "op": "create"}]'
  GROUP BY old."id"
) kept
WHERE fix."id" = kept."id";

DELETE FROM "content_fixes" WHERE "changes" = '[]';
