import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { and, countRows, or, prisma } from "@zoonk/db";
import { getAiSpendSince } from "./_utils/ai-spend-since";

export async function getAiSpendSummary(days: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const since = await getAiSpendSince(days);

  const [totals, unpriced] = await Promise.all([
    prisma.orm.public.AiCall.where((call) => call.createdAt.gte(since)).aggregate((aggregate) => ({
      cacheReadTokens: aggregate.sum("cacheReadTokens"),
      calls: aggregate.count(),
      costUsd: aggregate.sum("costUsd"),
      gatewayCostUsd: aggregate.sum("gatewayCostUsd"),
      inputTokens: aggregate.sum("inputTokens"),
      outputTokens: aggregate.sum("outputTokens"),
    })),
    countRows(
      prisma.orm.public.AiCall.where((call) =>
        and(
          or(
            call.inputTokens.gt(0),
            call.outputTokens.gt(0),
            call.audioSeconds.isNotNull(),
            call.characters.isNotNull(),
            call.images.isNotNull(),
          ),
          call.costUsd.isNull(),
          call.createdAt.gte(since),
        ),
      ),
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
