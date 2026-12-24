import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";
import { sortByCost } from "./_utils/sort-by-cost";

export async function listAiSpendByModel(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const rows = await prisma.orm.public.AiCall.where((call) => call.createdAt.gte(since))
    .groupBy("model", "serviceTier")
    .aggregate((aggregate) => ({
      cacheReadTokens: aggregate.sum("cacheReadTokens"),
      cacheWriteTokens: aggregate.sum("cacheWriteTokens"),
      calls: aggregate.count(),
      costUsd: aggregate.sum("costUsd"),
      gatewayCostUsd: aggregate.sum("gatewayCostUsd"),
      inputTokens: aggregate.sum("inputTokens"),
      outputTokens: aggregate.sum("outputTokens"),
    }));

  return sortByCost(rows).map((row) => ({
    ...row,
    cacheReadTokens: row.cacheReadTokens ?? 0,
    cacheWriteTokens: row.cacheWriteTokens ?? 0,
    costUsd: row.costUsd ?? 0,
    inputTokens: row.inputTokens ?? 0,
    outputTokens: row.outputTokens ?? 0,
  }));
}
