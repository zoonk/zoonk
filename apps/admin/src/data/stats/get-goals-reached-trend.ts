import "server-only";
import {
  registeredAnalyticsUserRelationWhere,
  registeredAnalyticsUserSql,
} from "@/data/stats/_utils/analytics-user-filter";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/** Goals store no completion date, so a reached goal is dated by its last update. */
export async function getGoalsReachedTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`goals.updated_at`,
    period,
    timeZone,
  });

  const rows = await queryRows(
    sql`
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
    `,
    { count: "pg/int4@1", date: "zoonk/day@1" },
  );

  return rows;
}

export async function countGoalsByStatus() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.Goal.where(registeredAnalyticsUserRelationWhere)
    .groupBy("status")
    .orderBy((goal) => goal.status.asc())
    .aggregate((aggregate) => ({ count: aggregate.count() }));
}
