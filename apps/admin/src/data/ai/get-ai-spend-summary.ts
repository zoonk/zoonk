import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { count, db, foundRow, gte, matching, sum, tables } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

export async function getAiSpendSummary(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const [totals, unpriced] = await Promise.all([
    db
      .select({
        cacheReadTokens: sum(tables.aiCalls.cacheReadTokens).mapWith(Number),
        calls: count(),
        costUsd: sum(tables.aiCalls.costUsd).mapWith(Number),
        gatewayCostUsd: sum(tables.aiCalls.gatewayCostUsd).mapWith(Number),
        inputTokens: sum(tables.aiCalls.inputTokens).mapWith(Number),
        outputTokens: sum(tables.aiCalls.outputTokens).mapWith(Number),
      })
      .from(tables.aiCalls)
      .where(gte(tables.aiCalls.createdAt, since))
      .then(foundRow),
    db.$count(
      tables.aiCalls,
      matching.aiCalls({
        OR: [
          { inputTokens: { gt: 0 } },
          { outputTokens: { gt: 0 } },
          { audioSeconds: { isNotNull: true } },
          { characters: { isNotNull: true } },
          { images: { isNotNull: true } },
        ],
        costUsd: { isNull: true },
        createdAt: { gte: since },
      }),
    ),
  ]);

  return {
    cacheReadTokens: totals.cacheReadTokens ?? 0,
    calls: totals.calls,
    costUsd: totals.costUsd ?? 0,
    gatewayCostUsd: totals.gatewayCostUsd ?? 0,
    inputTokens: totals.inputTokens ?? 0,
    outputTokens: totals.outputTokens ?? 0,
    unpricedCalls: unpriced,
  };
}
