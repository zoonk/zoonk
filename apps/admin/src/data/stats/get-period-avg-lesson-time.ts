import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonWhere } from "@/data/stats/_utils/lesson-run";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { and, prisma } from "@zoonk/db";

export async function getPeriodAvgLessonTime(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const result = await prisma.orm.public.LearningEvent.where(registeredAnalyticsUserRelationWhere)
    .where(timedLessonWhere)
    .where((event) => and(event.endedAt.gte(range.start), event.endedAt.lte(range.end)))
    .aggregate((aggregate) => ({ seconds: aggregate.avg("seconds") }));

  return result.seconds;
}
