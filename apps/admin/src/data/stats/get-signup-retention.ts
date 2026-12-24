import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

export type SignupRetentionRow = {
  d1Eligible: number;
  d1Retained: number;
  d7Eligible: number;
  d7Retained: number;
  d30Eligible: number;
  d30Retained: number;
  week2Eligible: number;
  week2Retained: number;
  week5Eligible: number;
  week5Retained: number;
  signups: number;
  signupWeek: Date;
};

const LAST_STUDY_DAY = 34;

/** Signup weeks use the staff calendar. Elapsed days and study use each learner's calendar. */
export const getSignupRetention = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });
    const createdAtSql = getZonedTimestampSql({ column: sql`users.created_at`, timeZone });
    // The local signup date can be one day either side of the UTC timestamp.
    const activity = getLearnerActivityDaysSql({
      end: new Date(range.end.getTime() + (LAST_STUDY_DAY + 1) * MS_PER_DAY),
      start: new Date(range.start.getTime() - MS_PER_DAY),
    });

    return queryRows(
      sql`
    WITH valid_zones AS MATERIALIZED (SELECT name FROM pg_timezone_names),
    cohort AS (
      SELECT
        users.id AS user_id,
        (users.created_at AT TIME ZONE 'UTC' AT TIME ZONE COALESCE(learner_zone.name, ${timeZone}))::date AS signup_date,
        (CURRENT_TIMESTAMP AT TIME ZONE COALESCE(learner_zone.name, ${timeZone}))::date AS today,
        DATE_TRUNC('week', ${createdAtSql})::date AS signup_week
      FROM users
      LEFT JOIN LATERAL (
        SELECT valid_zones.name
        FROM goals
        JOIN valid_zones ON valid_zones.name = goals.timezone
        WHERE goals.user_id = users.id
        ORDER BY goals.created_at, goals.id
        LIMIT 1
      ) learner_zone ON TRUE
      WHERE
        ${registeredAnalyticsUserSql}
        AND users.created_at >= ${range.start}
        AND users.created_at <= ${range.end}
    ),
    retention AS (
      SELECT
        cohort.signup_week,
        cohort.today - cohort.signup_date AS age,
        BOOL_OR(days.activity_date = cohort.signup_date + 1) AS d1,
        BOOL_OR(days.activity_date = cohort.signup_date + 7) AS d7,
        BOOL_OR(days.activity_date = cohort.signup_date + 30) AS d30,
        BOOL_OR(days.activity_date - cohort.signup_date BETWEEN 7 AND 13) AS week2,
        BOOL_OR(days.activity_date - cohort.signup_date BETWEEN 28 AND 34) AS week5
      FROM cohort
      LEFT JOIN (${activity}) days ON days.user_id = cohort.user_id
        AND days.activity_date BETWEEN cohort.signup_date + 1 AND cohort.signup_date + 34
      GROUP BY cohort.user_id, cohort.signup_week, cohort.today, cohort.signup_date
    )
    SELECT
      signup_week AS "signupWeek",
      COUNT(*)::int AS signups,
      COUNT(*) FILTER (WHERE age > 1)::int AS "d1Eligible",
      COUNT(*) FILTER (WHERE age > 1 AND d1)::int AS "d1Retained",
      COUNT(*) FILTER (WHERE age > 7)::int AS "d7Eligible",
      COUNT(*) FILTER (WHERE age > 7 AND d7)::int AS "d7Retained",
      COUNT(*) FILTER (WHERE age > 30)::int AS "d30Eligible",
      COUNT(*) FILTER (WHERE age > 30 AND d30)::int AS "d30Retained",
      COUNT(*) FILTER (WHERE age > 13)::int AS "week2Eligible",
      COUNT(*) FILTER (WHERE age > 13 AND week2)::int AS "week2Retained",
      COUNT(*) FILTER (WHERE age > 34)::int AS "week5Eligible",
      COUNT(*) FILTER (WHERE age > 34 AND week5)::int AS "week5Retained"
    FROM retention
    GROUP BY signup_week
    ORDER BY signup_week DESC
  `,
      {
        d1Eligible: "pg/int4@1",
        d1Retained: "pg/int4@1",
        d30Eligible: "pg/int4@1",
        d30Retained: "pg/int4@1",
        d7Eligible: "pg/int4@1",
        d7Retained: "pg/int4@1",
        signupWeek: "zoonk/day@1",
        signups: "pg/int4@1",
        week2Eligible: "pg/int4@1",
        week2Retained: "pg/int4@1",
        week5Eligible: "pg/int4@1",
        week5Retained: "pg/int4@1",
      },
    );
  },
);
