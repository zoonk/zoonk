import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type SQL, db, foundRow, sql } from "@zoonk/db";
import {
  type PromptOutcome,
  type PromptOutcomeRow,
  loadPrompts,
  promptOutcomesSql,
} from "./_utils/prompt-outcomes";

function promptSearchSql(search?: string) {
  if (!search) {
    return sql`TRUE`;
  }

  return sql`(
    strpos(lower(d.prompt), lower(${search}::text)) > 0
    OR strpos(lower(u.name), lower(${search}::text)) > 0
    OR strpos(lower(u.email), lower(${search}::text)) > 0
  )`;
}

/** Without an outcome filter, the page is picked before goals are grouped, so it reads only its learners' goals. */
function promptPageSql({
  limit,
  offset,
  outcome,
  where,
}: {
  limit: number;
  offset: number;
  outcome?: PromptOutcome;
  where: SQL;
}) {
  if (!outcome) {
    return sql`
      SELECT id, outcome, goal_ids
      FROM (${promptOutcomesSql({ page: { limit, offset }, where })}) prompts
      ORDER BY created_at DESC, id DESC
    `;
  }

  return sql`
    SELECT id, outcome, goal_ids
    FROM (${promptOutcomesSql({ where })}) prompts
    WHERE outcome = ${outcome}
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit} OFFSET ${offset}
  `;
}

async function cachedListPrompts(
  limit: number,
  offset: number,
  outcome?: PromptOutcome,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  // Staff and Firebase Test Lab robots aren't learners, as on the stats pages.
  const where = sql`u.analytics_disabled = FALSE AND ${promptSearchSql(search)}`;
  const outcomeFilter = outcome ? sql`outcome = ${outcome}` : sql`TRUE`;

  const [rows, count] = await Promise.all([
    db
      .execute<PromptOutcomeRow>(promptPageSql({ limit, offset, outcome, where }))
      .then((result) => result.rows),
    db
      .execute<{ total: bigint }>(sql`
        SELECT COUNT(*) AS total
        FROM (${promptOutcomesSql({ where })}) prompts
        WHERE ${outcomeFilter}
      `)
      .then((result) => foundRow(result.rows)),
  ]);

  return { prompts: await loadPrompts(rows), total: Number(count.total) };
}

export function listPrompts({
  limit,
  offset,
  outcome,
  search,
}: {
  limit: number;
  offset: number;
  outcome?: PromptOutcome;
  search?: string;
}) {
  return cachedListPrompts(limit, offset, outcome, search);
}

export type ListedPrompt = Awaited<ReturnType<typeof listPrompts>>["prompts"][number];
