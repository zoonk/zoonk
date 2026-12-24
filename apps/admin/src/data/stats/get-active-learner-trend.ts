import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { getStatsDateBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export const getActiveLearnerTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod) => {
    const dateBucketSql = getStatsDateBucketSql({ date: sql`days.activity_date`, period });

    return queryRows(
      sql`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(DISTINCT days.user_id)::int AS active,
        COUNT(DISTINCT days.user_id) FILTER (WHERE days.lessons_completed > 0)::int AS finishers,
        COUNT(*)::int AS days
      FROM (${getLearnerActivityDaysSql({ end, start })}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
      GROUP BY 1
      ORDER BY 1
    `,
      { active: "pg/int4@1", date: "zoonk/day@1", days: "pg/int4@1", finishers: "pg/int4@1" },
    );
  },
);
