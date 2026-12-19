import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { prisma } from "@zoonk/db";

export const getPeriodLearningTime = cacheAdminData(async (start: Date, end: Date) => {
  const result = await prisma.dailyProgress.aggregate({
    _sum: { timeSpentSeconds: true },
    where: { ...registeredAnalyticsUserRelationWhere, date: { gte: start, lte: end } },
  });

  return result._sum.timeSpentSeconds ?? 0;
});
