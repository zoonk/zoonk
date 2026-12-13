import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getActivePaidSubscriptionAtSql } from "@/data/stats/_utils/paid-subscription-overlap";
import { type RateTrendRow, toRateTrendPoint } from "@/data/stats/_utils/rate-trend";
import { type Sql, prisma, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

const BUCKET_UNIT = { all: "year", month: "day", year: "month" } as const satisfies Record<
  HistoryPeriod,
  string
>;

/**
 * Buckets are calendar days, months or years in the staff zone, so each one's end is that zone's
 * last moment of it, in UTC like the columns it's compared with.
 */
function getConversionBucketSeriesSql({
  end,
  period,
  start,
  timeZone,
}: {
  end: Date;
  period: HistoryPeriod;
  start: Date;
  timeZone: string;
}): Sql {
  const unit = BUCKET_UNIT[period];
  const step = sql`${`1 ${unit}`}::interval`;

  return sql`
    SELECT
      series.bucket_start,
      LEAST(series.bucket_start + ${step} - INTERVAL '1 millisecond', ${end}::timestamp)
        AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC' AS bucket_end
    FROM GENERATE_SERIES(
      DATE_TRUNC(${unit}::text, ${start}::timestamp),
      DATE_TRUNC(${unit}::text, ${end}::timestamp),
      ${step}
    ) AS series(bucket_start)
  `;
}

/**
 * A bucket before the first tracked learner has no rate; one with learners and no paid access is
 * an honest 0%.
 */
function hasConversionDenominator(row: RateTrendRow): boolean {
  return row.denominator > BigInt(0);
}

export const getConversionRateTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod, timeZone: string) => {
    const bucketSeriesSql = getConversionBucketSeriesSql({ end, period, start, timeZone });

    const activePaidSubscriptionSql = getActivePaidSubscriptionAtSql({
      pointInTime: sql`buckets.bucket_end`,
    });

    const results = await prisma.$queryRaw<RateTrendRow[]>`
      WITH buckets AS (
        ${bucketSeriesSql}
      )
      SELECT
        buckets.bucket_start::date AS date,
        (
          SELECT COUNT(DISTINCT subscriptions.reference_id)
          FROM subscriptions
          JOIN users ON users.id = subscriptions.reference_id
          WHERE
            ${trackedAnalyticsUserSql}
            AND users.created_at <= buckets.bucket_end
            AND ${activePaidSubscriptionSql}
        ) AS numerator,
        (
          SELECT COUNT(*)
          FROM users
          WHERE ${trackedAnalyticsUserSql} AND users.created_at <= buckets.bucket_end
        ) AS denominator
      FROM buckets
      ORDER BY buckets.bucket_start ASC
    `;

    return results
      .filter((row) => hasConversionDenominator(row))
      .map((row) => toRateTrendPoint(row));
  },
);
