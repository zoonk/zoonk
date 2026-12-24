import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { queryRows, sql } from "@zoonk/db";
import { PROMPT_OUTCOME_COLUMNS, loadPrompts, promptOutcomesSql } from "./_utils/prompt-outcomes";

export const getPrompt = cacheAdminData(async (id: string) => {
  const rows = await queryRows(
    sql`
    SELECT id, outcome, goal_ids
    FROM (${promptOutcomesSql({ where: sql`d.id = ${id}::uuid` })}) prompts
  `,
    PROMPT_OUTCOME_COLUMNS,
  );

  const [prompt] = await loadPrompts(rows);
  return prompt ?? null;
});

export type AdminPrompt = NonNullable<Awaited<ReturnType<typeof getPrompt>>>;
