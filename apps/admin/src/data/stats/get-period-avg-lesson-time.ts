import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { avg, db, foundRow, matching, tables } from "@zoonk/db";

export async function getPeriodAvgLessonTime(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const result = await db
    .select({ seconds: avg(tables.learningEvents.seconds).mapWith(Number) })
    .from(tables.learningEvents)
    .where(
      matching.learningEvents({
        ...registeredAnalyticsUserRelationWhere,
        ...timedLessonWhere,
        endedAt: { gte: range.start, lte: range.end },
      }),
    )
    .then(foundRow);

  return result.seconds;
}
