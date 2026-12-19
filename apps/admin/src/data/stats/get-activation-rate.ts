import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import "server-only";
import { registeredAnalyticsUserWhere } from "@/data/stats/_utils/analytics-user-filter";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getActivationRate = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const userWhere = {
      ...registeredAnalyticsUserWhere,
      createdAt: { gte: range.start, lte: range.end },
    };

    const [activated, total] = await Promise.all([
      prisma.user.count({
        where: {
          ...userWhere,
          learningEvents: { some: { endedAt: { not: null }, ...lessonRunWhere } },
        },
      }),
      prisma.user.count({ where: userWhere }),
    ]);

    const rate = total === 0 ? null : (activated / total) * 100;

    return { activated, rate, total };
  },
);
