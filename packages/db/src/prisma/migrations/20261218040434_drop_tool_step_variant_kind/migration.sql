-- One transaction, so the cleanup and the type change succeed or fail together. v2.11.1 can still
-- write a 'tool' variant when staff revert an old lesson fix, so writes to it wait until the commit.
BEGIN;

LOCK TABLE "step_variants" IN SHARE ROW EXCLUSIVE MODE;

-- Clear what still holds 'tool' the way 20261218014237_remove_plan_tools did, before the type change
-- below can cast it.
DELETE FROM "step_variants" WHERE "kind" = 'tool';

DELETE FROM "step_variant_generations" WHERE "kind" = 'tool';

-- A lesson fix's stored screens still list the 'tool' variants that migration deleted, so reading
-- or reverting the fix would fail to parse them or write them back.
CREATE FUNCTION "without_tool_variants"(snapshot JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_set(snapshot, '{screens}', COALESCE((
    SELECT jsonb_agg(
      CASE
        WHEN jsonb_typeof(screen -> 'variants') = 'array' THEN jsonb_set(screen, '{variants}', COALESCE((
          SELECT jsonb_agg(variant ORDER BY variant_position)
          FROM jsonb_array_elements(screen -> 'variants') WITH ORDINALITY AS v (variant, variant_position)
          WHERE variant ->> 'kind' IS DISTINCT FROM 'tool'
        ), '[]'::jsonb))
        ELSE screen
      END
      ORDER BY screen_position
    )
    FROM jsonb_array_elements(snapshot -> 'screens') WITH ORDINALITY AS s (screen, screen_position)
  ), '[]'::jsonb))
$$;

UPDATE "content_fixes"
SET "changes" = (
  SELECT jsonb_agg(
    CASE
      WHEN change ->> 'model' = 'Lesson' AND change ->> 'op' = 'setScreens' THEN change || jsonb_build_object(
        'before', "without_tool_variants"(change -> 'before'),
        'after', "without_tool_variants"(change -> 'after')
      )
      ELSE change
    END
    ORDER BY change_position
  )
  FROM jsonb_array_elements("changes") WITH ORDINALITY AS c (change, change_position)
)
WHERE jsonb_path_exists("changes", '$[*].before.screens[*].variants[*] ? (@.kind == "tool")')
  OR jsonb_path_exists("changes", '$[*].after.screens[*].variants[*] ? (@.kind == "tool")');

DROP FUNCTION "without_tool_variants"(JSONB);

-- AlterEnum
CREATE TYPE "StepVariantKind_new" AS ENUM ('field');
ALTER TABLE "step_variant_generations" ALTER COLUMN "kind" TYPE "StepVariantKind_new" USING ("kind"::text::"StepVariantKind_new");
ALTER TABLE "step_variants" ALTER COLUMN "kind" TYPE "StepVariantKind_new" USING ("kind"::text::"StepVariantKind_new");
ALTER TYPE "StepVariantKind" RENAME TO "StepVariantKind_old";
ALTER TYPE "StepVariantKind_new" RENAME TO "StepVariantKind";
DROP TYPE "public"."StepVariantKind_old";
COMMIT;
