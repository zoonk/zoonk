import "server-only";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { queryRows, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

/**
 * One row for every calendar day from `start` to `end` (UTC-midnight Dates), a day without calls
 * included. Each call counts on the day it happened in `timeZone`.
 */
export async function listDailyAiSpendBetween(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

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
}

/** Today and the `days` calendar days before it, in `timeZone`. */
export async function listDailyAiSpend({ days, timeZone }: { days: number; timeZone: string }) {
  const today = getDateInTimeZone({ date: await getRequestInstant(), timeZone });

  return listDailyAiSpendBetween(new Date(today.getTime() - days * MS_PER_DAY), today, timeZone);
}
