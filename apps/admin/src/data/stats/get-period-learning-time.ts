import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { and, prisma } from "@zoonk/db";

export async function getPeriodLearningTime(start: Date, end: Date) {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await prisma.orm.public.DailyProgress.where(registeredAnalyticsUserRelationWhere)
    .where((day) => and(day.date.gte(start), day.date.lte(end)))
    .aggregate((aggregate) => ({ seconds: aggregate.sum("timeSpentSeconds") }));

  return result.seconds ?? 0;
}
