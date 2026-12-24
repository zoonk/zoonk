import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import "server-only";
import { registeredAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { lessonRunWhere } from "@/data/stats/_utils/lesson-run";
import { getZonedRange } from "@/lib/zoned-range";
import { and, countRows, prisma } from "@zoonk/db";

export const getPeriodCompletionRate = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const runs = prisma.orm.public.LearningEvent.where(registeredAnalyticsUserRelationWhere)
      .where(lessonRunWhere)
      .where((event) => and(event.startedAt.gte(range.start), event.startedAt.lte(range.end)));

    const [started, completed] = await Promise.all([
      countRows(runs),
      countRows(runs.where((event) => event.endedAt.isNotNull())),
    ]);

    return started === 0 ? null : (completed / started) * 100;
  },
);
