import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export async function getPeriodAvgLessonTime(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const result = await prisma.learningEvent.aggregate({
    _avg: { seconds: true },
    where: {
      ...registeredAnalyticsUserRelationWhere,
      ...timedLessonWhere,
      endedAt: { gte: range.start, lte: range.end },
    },
  });

  return result._avg.seconds;
}
