import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

export async function listAiSpendByModel(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const rows = await prisma.aiCall.groupBy({
    _count: { id: true },
    _sum: {
      cacheReadTokens: true,
      cacheWriteTokens: true,
      costUsd: true,
      gatewayCostUsd: true,
      inputTokens: true,
      outputTokens: true,
    },
    by: ["model", "serviceTier"],
    orderBy: { _sum: { costUsd: "desc" } },
    where: { createdAt: { gte: since } },
  });

  return rows.map((row) => ({
    cacheReadTokens: row._sum.cacheReadTokens ?? 0,
    cacheWriteTokens: row._sum.cacheWriteTokens ?? 0,
    calls: row._count.id,
    costUsd: row._sum.costUsd ?? 0,
    gatewayCostUsd: row._sum.gatewayCostUsd,
    inputTokens: row._sum.inputTokens ?? 0,
    model: row.model,
    outputTokens: row._sum.outputTokens ?? 0,
    serviceTier: row.serviceTier,
  }));
}
