import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

export async function getAiSpendSummary(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const [totals, unpriced] = await Promise.all([
    prisma.aiCall.aggregate({
      _count: { id: true },
      _sum: {
        cacheReadTokens: true,
        costUsd: true,
        gatewayCostUsd: true,
        inputTokens: true,
        outputTokens: true,
      },
      where: { createdAt: { gte: since } },
    }),
    prisma.aiCall.count({
      where: {
        OR: [
          { inputTokens: { gt: 0 } },
          { outputTokens: { gt: 0 } },
          { audioSeconds: { not: null } },
          { characters: { not: null } },
          { images: { not: null } },
        ],
        costUsd: null,
        createdAt: { gte: since },
      },
    }),
  ]);

  return {
    cacheReadTokens: totals._sum.cacheReadTokens ?? 0,
    calls: totals._count.id,
    costUsd: totals._sum.costUsd ?? 0,
    gatewayCostUsd: totals._sum.gatewayCostUsd ?? 0,
    inputTokens: totals._sum.inputTokens ?? 0,
    outputTokens: totals._sum.outputTokens ?? 0,
    unpricedCalls: unpriced,
  };
}
