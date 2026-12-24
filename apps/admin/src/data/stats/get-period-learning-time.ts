import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export async function getPeriodLearningTime(start: Date, end: Date) {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await prisma.dailyProgress.aggregate({
    _sum: { timeSpentSeconds: true },
    where: { ...registeredAnalyticsUserRelationWhere, date: { gte: start, lte: end } },
  });

  return result._sum.timeSpentSeconds ?? 0;
}
