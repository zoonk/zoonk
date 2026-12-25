import "server-only";
import { getAnswersSql } from "@/data/stats/_utils/answer-accuracy";
import { type RateTrendRow, toRateTrendPoints } from "@/data/stats/_utils/rate-trend";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { db, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export async function getAccuracyRateTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`answers.answered_at`,
    period,
    timeZone,
  });

  const { rows: results } = await db.execute<RateTrendRow>(sql`
      SELECT
        ${dateBucketSql} AS date,
        SUM(answers.correct) AS numerator,
        SUM(answers.correct + answers.incorrect) AS denominator
      FROM (${getAnswersSql(range)}) answers
      GROUP BY 1
      ORDER BY 1 ASC
    `);

  return toRateTrendPoints(results);
}
