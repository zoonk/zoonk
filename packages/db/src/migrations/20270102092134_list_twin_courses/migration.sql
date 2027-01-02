-- Each of these subjects was made twice, under two names the search for an existing course missed.
-- The later course is listed as the one that came first, and whoever already studies one keeps their plan.
-- Databases without both courses are left as they are.
UPDATE "courses" AS "course"
SET "listed_as_id" = "listed"."id"
FROM (
  VALUES
    ('java-programming', 'java'),
    ('javascript-programming', 'javascript'),
    ('database-systems', 'databases'),
    ('sat-test-taking-strategies', 'sat-test-strategy'),
    ('estrategias-para-concursos-publicos-pt', 'estrategia-para-concursos-pt'),
    ('contabilidade-aplicada-ao-setor-publico-pt', 'contabilidade-publica-pt')
) AS "pair" ("slug", "listed_slug")
JOIN "organizations" AS "organization" ON "organization"."slug" = 'ai'
JOIN "courses" AS "listed"
  ON "listed"."organization_id" = "organization"."id" AND "listed"."slug" = "pair"."listed_slug"
WHERE "course"."organization_id" = "organization"."id"
  AND "course"."slug" = "pair"."slug"
  AND "course"."listed_as_id" IS NULL
  AND "listed"."listed_as_id" IS NULL
  AND "course"."language" = "listed"."language"
  AND "course"."audience" IS NOT DISTINCT FROM "listed"."audience"
  AND "course"."country" IS NOT DISTINCT FROM "listed"."country"
  AND "course"."visibility" = 'public'
  AND "listed"."visibility" = 'public';
