import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, sql } from "@zoonk/db";

export const getDailySignups = cacheAdminData(async (start: Date, end: Date, timeZone: string) => {
  const range = getZonedRange({ end, start, timeZone });
  const createdAtSql = getZonedTimestampSql({ column: sql`created_at`, timeZone });

  const results = await prisma.$queryRaw<{ date: Date; count: bigint }[]>`
    SELECT ${createdAtSql}::date AS date, COUNT(*) AS count
    FROM users
    WHERE ${registeredAnalyticsUserSql} AND created_at >= ${range.start} AND created_at <= ${range.end}
    GROUP BY 1
    ORDER BY 1 ASC
  `;

  return results.map((row) => ({ count: Number(row.count), date: row.date }));
});
