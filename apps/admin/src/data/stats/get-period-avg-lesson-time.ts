import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonWhere } from "@/data/stats/_utils/timed-lesson";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getPeriodAvgLessonTime = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const result = await prisma.learningEvent.aggregate({
      _avg: { seconds: true },
      where: {
        ...trackedAnalyticsUserRelationWhere,
        ...timedLessonWhere,
        endedAt: { gte: range.start, lte: range.end },
      },
    });

    return result._avg.seconds ?? 0;
  },
);
