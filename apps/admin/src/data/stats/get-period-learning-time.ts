import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, foundRow, matching, sum, tables } from "@zoonk/db";

export async function getPeriodLearningTime(start: Date, end: Date) {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await db
    .select({ seconds: sum(tables.dailyProgress.timeSpentSeconds).mapWith(Number) })
    .from(tables.dailyProgress)
    .where(
      matching.dailyProgress({
        ...registeredAnalyticsUserRelationWhere,
        date: { gte: start, lte: end },
      }),
    )
    .then(foundRow);

  return result.seconds ?? 0;
}
