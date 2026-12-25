import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { count, db, eq, foundRow, sum, tables } from "@zoonk/db";

export async function getRunAiUsage(runId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const usage = await db
    .select({
      calls: count(),
      costUsd: sum(tables.aiCalls.costUsd).mapWith(Number),
      inputTokens: sum(tables.aiCalls.inputTokens).mapWith(Number),
      outputTokens: sum(tables.aiCalls.outputTokens).mapWith(Number),
    })
    .from(tables.aiCalls)
    .where(eq(tables.aiCalls.runId, runId))
    .then(foundRow);

  if (usage.calls === 0) {
    return null;
  }

  return {
    costUsd: usage.costUsd,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  };
}
