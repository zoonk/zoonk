import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import "server-only";
import { lessonRunSql } from "@/data/stats/_utils/lesson-run";
import { toRateTrendPoints } from "@/data/stats/_utils/rate-trend";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/** Reads the learning ledger, so the trend survives lessons being deleted. */
export async function getCompletionRateTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`learning_events.started_at`,
    period,
    timeZone,
  });

  const results = await queryRows(
    sql`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(*) FILTER (WHERE learning_events.ended_at IS NOT NULL) AS numerator,
        COUNT(*) AS denominator
      FROM learning_events
      JOIN users ON users.id = learning_events.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND ${lessonRunSql}
        AND learning_events.started_at >= ${range.start}
        AND learning_events.started_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    { date: "zoonk/day@1", denominator: "pg/int8@1", numerator: "pg/int8@1" },
  );

  return toRateTrendPoints(results);
}
