import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { timedLessonSql } from "@/data/stats/_utils/lesson-run";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export async function getAvgLessonTimeTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`learning_events.ended_at`,
    period,
    timeZone,
  });

  const results = await queryRows(
    sql`
      SELECT
        ${dateBucketSql} AS date,
        AVG(learning_events.seconds)::float AS count
      FROM learning_events
      JOIN users ON users.id = learning_events.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND ${timedLessonSql}
        AND learning_events.ended_at >= ${range.start}
        AND learning_events.ended_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    { count: "pg/float8@1", date: "zoonk/day@1" },
  );

  return results;
}
