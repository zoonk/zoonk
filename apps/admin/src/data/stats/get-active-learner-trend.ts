import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { getStatsDateBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

type ActivityBucket = { active: number; date: Date; days: number; finishers: number };

export async function getActiveLearnerTrend(start: Date, end: Date, period: HistoryPeriod) {
  "use cache: private";
  await requireAdminRouteAccess();

  const dateBucketSql = getStatsDateBucketSql({ date: sql`days.activity_date`, period });

  return db
    .execute<ActivityBucket>(sql`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(DISTINCT days.user_id)::int AS active,
        COUNT(DISTINCT days.user_id) FILTER (WHERE days.lessons_completed > 0)::int AS finishers,
        COUNT(*)::int AS days
      FROM (${getLearnerActivityDaysSql({ end, start })}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
      GROUP BY 1
      ORDER BY 1
    `)
    .then(({ rows }) => rows);
}
