import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { queryRows, sql } from "@zoonk/db";
import { PROMPT_OUTCOME_COLUMNS, loadPrompts, promptOutcomesSql } from "./_utils/prompt-outcomes";

export async function getPrompt(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await queryRows(
    sql`
    SELECT id, outcome, goal_ids
    FROM (${promptOutcomesSql({ where: sql`d.id = ${id}::uuid` })}) prompts
  `,
    PROMPT_OUTCOME_COLUMNS,
  );

  const [prompt] = await loadPrompts(rows);
  return prompt ?? null;
}

export type AdminPrompt = NonNullable<Awaited<ReturnType<typeof getPrompt>>>;
