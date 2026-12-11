import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import {
  getLearnerActivityDaysSql,
  getLearnerRetentionSql,
} from "@/data/stats/_utils/learner-activity";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, sql } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

export type SignupRetentionRow = {
  d1Eligible: number;
  d1Retained: number;
  d7Eligible: number;
  d7Retained: number;
  d30Eligible: number;
  d30Retained: number;
  signups: number;
  signupWeek: Date;
};

/**
 * A learner counts for a day only once that day has passed, so young cohorts don't read as churned.
 * Signup days and "today" are the staff zone's.
 */
export const getSignupRetention = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });
    const today = getDateInTimeZone({ date: new Date(), timeZone });
    const createdAtSql = getZonedTimestampSql({ column: sql`users.created_at`, timeZone });

    return prisma.$queryRaw<SignupRetentionRow[]>`
    WITH cohort AS (
      SELECT
        users.id AS user_id,
        ${createdAtSql}::date AS signup_date,
        DATE_TRUNC('week', ${createdAtSql})::date AS signup_week
      FROM users
      WHERE
        ${trackedAnalyticsUserSql}
        AND users.created_at >= ${range.start}
        AND users.created_at <= ${range.end}
    ),
    activity AS (
      SELECT days.user_id, days.activity_date
      FROM (${getLearnerActivityDaysSql({ end: today, start })}) days
      WHERE days.user_id IN (SELECT cohort.user_id FROM cohort)
    ),
    retention AS (${getLearnerRetentionSql({ today })})
    SELECT
      cohort.signup_week AS "signupWeek",
      COUNT(*)::int AS signups,
      COUNT(*) FILTER (WHERE retention.d1_eligible)::int AS "d1Eligible",
      COUNT(*) FILTER (WHERE retention.d1_eligible AND retention.d1_retained)::int AS "d1Retained",
      COUNT(*) FILTER (WHERE retention.d7_eligible)::int AS "d7Eligible",
      COUNT(*) FILTER (WHERE retention.d7_eligible AND retention.d7_retained)::int AS "d7Retained",
      COUNT(*) FILTER (WHERE retention.d30_eligible)::int AS "d30Eligible",
      COUNT(*) FILTER (WHERE retention.d30_eligible AND retention.d30_retained)::int AS "d30Retained"
    FROM cohort
    JOIN retention ON retention.user_id = cohort.user_id
    GROUP BY cohort.signup_week
    ORDER BY cohort.signup_week DESC
  `;
  },
);
