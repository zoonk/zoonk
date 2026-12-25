import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { db, sql } from "@zoonk/db";

export async function getDailySignups(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });
  const createdAtSql = getZonedTimestampSql({ column: sql`created_at`, timeZone });

  const { rows: results } = await db.execute<{ date: Date; count: bigint }>(sql`
    SELECT ${createdAtSql}::date AS date, COUNT(*) AS count
    FROM users
    WHERE ${registeredAnalyticsUserSql} AND created_at >= ${range.start} AND created_at <= ${range.end}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  return results.map((row) => ({ count: Number(row.count), date: row.date }));
}
