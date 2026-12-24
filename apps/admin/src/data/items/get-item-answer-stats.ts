import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { and, prisma } from "@zoonk/db";

export type ItemAnswerStats = { attempts: number; correct: number };

const EMPTY_STATS: ItemAnswerStats = { attempts: 0, correct: 0 };

async function cachedGetItemAnswerStats(itemIdsKey: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const itemIds = itemIdsKey ? itemIdsKey.split(",") : [];

  if (itemIds.length === 0) {
    return new Map<string, ItemAnswerStats>();
  }

  const rows = await prisma.orm.public.Attempt.where((attempt) =>
    and(attempt.itemId.in(itemIds), trackedAnalyticsUserRelationWhere(attempt)),
  )
    .groupBy("itemId", "isCorrect")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  return rows.reduce((stats, row) => {
    const itemId = row.itemId ?? "";
    const current = stats.get(itemId) ?? EMPTY_STATS;
    const count = row.count;

    return stats.set(itemId, {
      attempts: current.attempts + count,
      correct: current.correct + (row.isCorrect ? count : 0),
    });
  }, new Map<string, ItemAnswerStats>());
}

/** Accounts left out of analytics are left out here too. */
export async function getItemAnswerStats(itemIds: string[]): Promise<Map<string, ItemAnswerStats>> {
  return cachedGetItemAnswerStats(itemIds.toSorted().join(","));
}

export function readItemAnswerStats(
  stats: Map<string, ItemAnswerStats>,
  itemId: string,
): ItemAnswerStats {
  return stats.get(itemId) ?? EMPTY_STATS;
}

export function getItemAccuracy({ attempts, correct }: ItemAnswerStats): number | null {
  return attempts === 0 ? null : (correct / attempts) * 100;
}
