import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { lessonRunSql } from "@/data/stats/_utils/lesson-run";
import { toRateTrendPoints } from "@/data/stats/_utils/rate-trend";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export async function getActivationRateTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`users.created_at`,
    period,
    timeZone,
  });

  const results = await queryRows(
    sql`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(*) FILTER (
          WHERE EXISTS (
            SELECT 1
            FROM learning_events
            WHERE learning_events.user_id = users.id
              AND ${lessonRunSql}
              AND learning_events.ended_at IS NOT NULL
          )
        ) AS numerator,
        COUNT(*) AS denominator
      FROM users
      WHERE
        ${registeredAnalyticsUserSql}
        AND users.created_at >= ${range.start}
        AND users.created_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    { date: "zoonk/day@1", denominator: "pg/int8@1", numerator: "pg/int8@1" },
  );

  return toRateTrendPoints(results);
}
