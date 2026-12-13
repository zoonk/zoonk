import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { type RateTrendRow, toRateTrendPoint } from "@/data/stats/_utils/rate-trend";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, sql } from "@zoonk/db";
import { BRAIN_POWER_PER_LESSON } from "@zoonk/utils/brain-power";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export const getActivationRateTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });

    const dateBucketSql = getStatsTimestampBucketSql({
      column: sql`users.created_at`,
      period,
      timeZone,
    });

    const results = await prisma.$queryRaw<RateTrendRow[]>`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(*) FILTER (
          WHERE user_progress.total_brain_power >= ${BRAIN_POWER_PER_LESSON}
        ) AS numerator,
        COUNT(*) AS denominator
      FROM users
      LEFT JOIN user_progress ON user_progress.user_id = users.id
      WHERE
        ${trackedAnalyticsUserSql}
        AND users.created_at >= ${range.start}
        AND users.created_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return results.map((row) => toRateTrendPoint(row));
  },
);
