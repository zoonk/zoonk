import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { and, prisma } from "@zoonk/db";

export const getPeriodLearningTime = cacheAdminData(async (start: Date, end: Date) => {
  const result = await prisma.orm.public.DailyProgress.where(registeredAnalyticsUserRelationWhere)
    .where((day) => and(day.date.gte(start), day.date.lte(end)))
    .aggregate((aggregate) => ({ seconds: aggregate.sum("timeSpentSeconds") }));

  return result.seconds ?? 0;
});
