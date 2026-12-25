import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { count, db, matching, tables } from "@zoonk/db";

export type ItemAnswerStats = { attempts: number; correct: number };

const EMPTY_STATS: ItemAnswerStats = { attempts: 0, correct: 0 };

async function cachedGetItemAnswerStats(itemIdsKey: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const itemIds = itemIdsKey ? itemIdsKey.split(",") : [];

  if (itemIds.length === 0) {
    return new Map<string, ItemAnswerStats>();
  }

  const rows = await db
    .select({
      isCorrect: tables.attempts.isCorrect,
      itemId: tables.attempts.itemId,
      total: count(),
    })
    .from(tables.attempts)
    .where(matching.attempts({ itemId: { in: itemIds }, ...trackedAnalyticsUserRelationWhere }))
    .groupBy(tables.attempts.itemId, tables.attempts.isCorrect);

  return rows.reduce((stats, row) => {
    const itemId = row.itemId ?? "";
    const current = stats.get(itemId) ?? EMPTY_STATS;

    return stats.set(itemId, {
      attempts: current.attempts + row.total,
      correct: current.correct + (row.isCorrect ? row.total : 0),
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
