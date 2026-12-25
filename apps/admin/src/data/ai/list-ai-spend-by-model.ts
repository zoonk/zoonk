import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { count, db, desc, gte, sum, tables } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

export async function listAiSpendByModel(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const rows = await db
    .select({
      calls: count(),
      costUsd: sum(tables.aiCalls.costUsd).mapWith(Number),
      inputTokens: sum(tables.aiCalls.inputTokens).mapWith(Number),
      model: tables.aiCalls.model,
      outputTokens: sum(tables.aiCalls.outputTokens).mapWith(Number),
      serviceTier: tables.aiCalls.serviceTier,
    })
    .from(tables.aiCalls)
    .where(gte(tables.aiCalls.createdAt, since))
    .groupBy(tables.aiCalls.model, tables.aiCalls.serviceTier)
    .orderBy(desc(sum(tables.aiCalls.costUsd)));

  return rows.map((row) => ({
    calls: row.calls,
    costUsd: row.costUsd ?? 0,
    inputTokens: row.inputTokens ?? 0,
    model: row.model,
    outputTokens: row.outputTokens ?? 0,
    serviceTier: row.serviceTier,
  }));
}
