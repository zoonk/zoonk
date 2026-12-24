import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { getStatsDateBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Sql, queryRows, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

const EARLIER_DAYS_IN_WEEK = 6;

const RHYTHM_COLUMNS = {
  daily: { codecId: "pg/float8@1", nullable: true },
  weekly: { codecId: "pg/float8@1", nullable: true },
} as const;

/**
 * Days before anyone was active are left out, so an all-time average isn't diluted, and so are days
 * after today in the staff zone.
 */
function getRhythmSeriesSql({
  end,
  start,
  timeZone,
}: {
  end: Date;
  start: Date;
  timeZone: string;
}): Sql {
  const today = getDateInTimeZone({ date: new Date(), timeZone });
  const activityStart = new Date(start.getTime() - EARLIER_DAYS_IN_WEEK * MS_PER_DAY);

  return sql`
    WITH activity AS (
      SELECT days.user_id, days.activity_date
      FROM (${getLearnerActivityDaysSql({ end, start: activityStart })}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
    ),
    series AS (
      SELECT GENERATE_SERIES(
        GREATEST(${start}::date, (SELECT MIN(activity.activity_date) FROM activity)),
        LEAST(${end}::date, ${today}::date),
        INTERVAL '1 day'
      )::date AS day
    )
    SELECT
      series.day,
      COUNT(DISTINCT activity.user_id) FILTER (WHERE activity.activity_date = series.day) AS daily,
      COUNT(DISTINCT activity.user_id) AS weekly
    FROM series
    LEFT JOIN activity
      ON activity.activity_date BETWEEN series.day - ${EARLIER_DAYS_IN_WEEK}::int AND series.day
    GROUP BY series.day
  `;
}

export async function getActiveLearnerAverages(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [averages] = await queryRows(
    sql`
    SELECT AVG(rhythm.daily)::float AS daily, AVG(rhythm.weekly)::float AS weekly
    FROM (${getRhythmSeriesSql({ end, start, timeZone })}) rhythm
  `,
    RHYTHM_COLUMNS,
  );

  return { daily: averages?.daily ?? 0, weekly: averages?.weekly ?? 0 };
}

export async function getActiveLearnerRhythmTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const dateBucketSql = getStatsDateBucketSql({ date: sql`rhythm.day`, period });

  return queryRows(
    sql`
      SELECT
        ${dateBucketSql} AS date,
        AVG(rhythm.daily)::float AS daily,
        AVG(rhythm.weekly)::float AS weekly
      FROM (${getRhythmSeriesSql({ end, start, timeZone })}) rhythm
      GROUP BY ${dateBucketSql}
      ORDER BY ${dateBucketSql} ASC
    `,
    { ...RHYTHM_COLUMNS, date: "zoonk/day@1" },
  );
}
