import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonWhere } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { and, prisma } from "@zoonk/db";

export const getPeriodAvgLessonTime = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const result = await prisma.orm.public.LearningEvent.where(registeredAnalyticsUserRelationWhere)
      .where(timedLessonWhere)
      .where((event) => and(event.endedAt.gte(range.start), event.endedAt.lte(range.end)))
      .aggregate((aggregate) => ({ seconds: aggregate.avg("seconds") }));

    return result.seconds;
  },
);
