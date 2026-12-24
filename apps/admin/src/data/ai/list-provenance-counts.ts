import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { queryRows, sql } from "@zoonk/db";

const provenanceTables = [
  "lessons",
  "steps",
  "items",
  "skills",
  "chapters",
  "mediaAssets",
  "answerExplanations",
  "sourceChangeNotices",
  "memoryFacts",
  "planChanges",
] as const;

export type ProvenanceTable = (typeof provenanceTables)[number];

/** Memory facts and plan changes only carry provenance when a model wrote them. */
export async function listProvenanceCounts(periodDays: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await queryRows(
    sql`
    WITH period AS (
      SELECT (NOW() AT TIME ZONE 'UTC') - make_interval(days => ${periodDays}::int) AS since
    ),
    provenance AS (
      SELECT 'lessons' AS "table", model, prompt_version, generated_at FROM library_lessons
      UNION ALL SELECT 'steps', model, prompt_version, generated_at FROM library_steps
      UNION ALL SELECT 'items', model, prompt_version, generated_at FROM items
      UNION ALL SELECT 'skills', model, prompt_version, generated_at FROM skills
      UNION ALL SELECT 'chapters', model, prompt_version, generated_at FROM library_chapters
      UNION ALL SELECT 'mediaAssets', model, prompt_version, generated_at FROM media_assets
      UNION ALL SELECT 'answerExplanations', model, prompt_version, generated_at FROM answer_explanations
      UNION ALL SELECT 'sourceChangeNotices', model, prompt_version, generated_at FROM source_change_notices
      UNION ALL SELECT 'memoryFacts', model, prompt_version, generated_at FROM memory_facts
      UNION ALL SELECT 'planChanges', model, prompt_version, generated_at FROM plan_changes
    )
    SELECT provenance."table", model, prompt_version AS "promptVersion", COUNT(*) AS rows
    FROM provenance, period
    WHERE model IS NOT NULL AND generated_at >= period.since
    GROUP BY provenance."table", model, prompt_version
  `,
    {
      model: "pg/text@1",
      promptVersion: { codecId: "pg/text@1", nullable: true },
      rows: "pg/int8@1",
      table: "pg/text@1",
    },
  );

  return provenanceTables.flatMap((table) =>
    rows
      .filter((row) => row.table === table)
      .map((row) => ({ ...row, rows: Number(row.rows), table }))
      .toSorted((a, b) => b.rows - a.rows),
  );
}
