import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getPeriodCompletionRate = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const where = {
      ...registeredAnalyticsUserRelationWhere,
      ...lessonRunWhere,
      startedAt: { gte: range.start, lte: range.end },
    } as const;

    const [started, completed] = await Promise.all([
      prisma.learningEvent.count({ where }),
      prisma.learningEvent.count({ where: { ...where, endedAt: { not: null } } }),
    ]);

    return started === 0 ? null : (completed / started) * 100;
  },
);
