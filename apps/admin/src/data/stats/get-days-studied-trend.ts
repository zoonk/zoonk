import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getStatsDateBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { prisma, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/** One learner's day counts once, when they finished at least one activity on it in any goal. */
export const getDaysStudiedTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod) => {
    const dateBucketSql = getStatsDateBucketSql({ date: sql`daily_progress.date`, period });

    return prisma.$queryRaw<{ date: Date; days: number }[]>`
      SELECT ${dateBucketSql} AS date, COUNT(*)::int AS days
      FROM daily_progress
      JOIN users ON users.id = daily_progress.user_id
      WHERE
        ${trackedAnalyticsUserSql}
        AND daily_progress.lessons_completed > 0
        AND daily_progress.date >= ${start}::date
        AND daily_progress.date <= ${end}::date
      GROUP BY ${dateBucketSql}
      ORDER BY ${dateBucketSql} ASC
    `;
  },
);
