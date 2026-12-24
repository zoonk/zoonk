import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { toRateTrendPoints } from "@/data/stats/_utils/rate-trend";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Sql, queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/**
 * Better Auth overwrites the billing-period start on renewals, but Stripe rows use UUIDv7 and keep
 * their creation time. Legacy manual UUIDs fall back to their stored billing-period start.
 */
function getInferredPaidAccessStartSql(): Sql {
  return sql`COALESCE(
    uuid_extract_timestamp(subscriptions.id),
    subscriptions.period_start
  )`;
}

function getActivePaidSubscriptionAtSql(pointInTime: Sql): Sql {
  const paidAccessStartSql = getInferredPaidAccessStartSql();

  return sql`
    subscriptions.plan != 'free'
    AND ${paidAccessStartSql} <= ${pointInTime}
    AND (
      (
        subscriptions.status = 'active'
        AND COALESCE(subscriptions.ended_at, 'infinity'::timestamp) > ${pointInTime}
      )
      OR (
        subscriptions.status = 'canceled'
        AND COALESCE(subscriptions.ended_at, subscriptions.period_end) > ${pointInTime}
      )
    )
  `;
}

const BUCKET_UNIT = { all: "year", month: "day", year: "month" } as const satisfies Record<
  HistoryPeriod,
  string
>;

/**
 * Buckets are calendar days, months or years in the staff zone, so each one's end is that zone's
 * last moment of it, in UTC like the columns it's compared with.
 */
function getPaidShareBucketSeriesSql({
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

export async function getPaidShare(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const bucketSeriesSql = getPaidShareBucketSeriesSql({ end, period, start, timeZone });

  const activePaidSubscriptionSql = getActivePaidSubscriptionAtSql(sql`buckets.bucket_end`);

  const results = await queryRows(
    sql`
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
            ${registeredAnalyticsUserSql}
            AND users.created_at <= buckets.bucket_end
            AND ${activePaidSubscriptionSql}
        ) AS numerator,
        (
          SELECT COUNT(*)
          FROM users
          WHERE ${registeredAnalyticsUserSql} AND users.created_at <= buckets.bucket_end
        ) AS denominator
      FROM buckets
      ORDER BY buckets.bucket_start ASC
    `,
    { date: "zoonk/day@1", denominator: "pg/int8@1", numerator: "pg/int8@1" },
  );

  const trend = toRateTrendPoints(results);
  const last = results.at(-1);

  return {
    paid: Number(last?.numerator ?? 0n),
    rate: trend.at(-1)?.count ?? null,
    total: Number(last?.denominator ?? 0n),
    trend,
  };
}
