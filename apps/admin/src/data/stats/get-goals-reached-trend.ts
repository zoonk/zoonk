import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import {
  registeredAnalyticsUserRelationWhere,
  registeredAnalyticsUserSql,
} from "@/data/stats/_utils/analytics-user-filter";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/** Goals store no completion date, so a reached goal is dated by its last update. */
export const getGoalsReachedTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const dateBucketSql = getStatsTimestampBucketSql({
      column: sql`goals.updated_at`,
      period,
      timeZone,
    });

    const rows = await prisma.$queryRaw<{ count: number; date: Date }[]>`
      SELECT ${dateBucketSql} AS date, COUNT(*)::int AS count
      FROM goals
      JOIN users ON users.id = goals.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND goals.status = 'completed'
        AND goals.updated_at >= ${range.start}
        AND goals.updated_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return rows;
  },
);

export const countGoalsByStatus = cacheAdminData(async () => {
  const rows = await prisma.goal.groupBy({
    _count: { status: true },
    by: ["status"],
    orderBy: { status: "asc" },
    where: registeredAnalyticsUserRelationWhere,
  });

  return rows.map((row) => ({ count: row._count.status, status: row.status }));
});
