import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { type Filter, db, matching, tables } from "@zoonk/db";

export async function getPeriodCompletionRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const where = {
    ...registeredAnalyticsUserRelationWhere,
    ...lessonRunWhere,
    startedAt: { gte: range.start, lte: range.end },
  } satisfies Filter<"learningEvents">;

  const [started, completed] = await Promise.all([
    db.$count(tables.learningEvents, matching.learningEvents(where)),
    db.$count(
      tables.learningEvents,
      matching.learningEvents({ ...where, endedAt: { isNotNull: true } }),
    ),
  ]);

  return started === 0 ? null : (completed / started) * 100;
}
