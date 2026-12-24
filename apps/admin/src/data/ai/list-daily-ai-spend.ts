import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

/**
 * One row for every calendar day from `start` to `end` (UTC-midnight Dates), a day without calls
 * included. Each call counts on the day it happened in `timeZone`.
 */
export const listDailyAiSpendBetween = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const range = getZonedRange({ end, start, timeZone });
    const createdAtSql = getZonedTimestampSql({ column: sql`created_at`, timeZone });

    const rows = await queryRows(
      sql`
      SELECT days.day, spend.cost_usd
      FROM generate_series(
        ${start}::date::timestamp,
        ${end}::date::timestamp,
        interval '1 day'
      ) AS days(day)
      LEFT JOIN (
        SELECT ${createdAtSql}::date AS day, SUM(cost_usd) AS cost_usd
        FROM ai_calls
        WHERE created_at >= ${range.start} AND created_at <= ${range.end}
        GROUP BY 1
      ) spend ON spend.day = days.day::date
      ORDER BY days.day
    `,
      { cost_usd: { codecId: "pg/float8@1", nullable: true }, day: "pg/timestamp-date@1" },
    );

    return rows.map((row) => ({ costUsd: row.cost_usd ?? 0, day: row.day }));
  },
);

/** Today and the `days` calendar days before it, in `timeZone`. */
export function listDailyAiSpend({ days, timeZone }: { days: number; timeZone: string }) {
  const today = getDateInTimeZone({ date: new Date(), timeZone });

  return listDailyAiSpendBetween(new Date(today.getTime() - days * MS_PER_DAY), today, timeZone);
}
