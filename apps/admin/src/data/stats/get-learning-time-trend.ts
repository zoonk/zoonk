import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getStatsDateBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { queryRows, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

export const getLearningTimeTrend = cacheAdminData(
  async (start: Date, end: Date, period: HistoryPeriod) => {
    const dateBucketSql = getStatsDateBucketSql({ date: sql`daily_progress.date`, period });

    const results = await queryRows(
      sql`
      SELECT
        ${dateBucketSql} AS date,
        SUM(daily_progress.time_spent_seconds) AS count
      FROM daily_progress
      JOIN users ON users.id = daily_progress.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND daily_progress.date >= ${start}
        AND daily_progress.date <= ${end}
      GROUP BY ${dateBucketSql}
      ORDER BY ${dateBucketSql} ASC
    `,
      { count: "pg/int8@1", date: "zoonk/day@1" },
    );

    return results.map((row) => ({ count: Number(row.count), date: row.date }));
  },
);
