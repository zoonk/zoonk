import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAiSpendSince } from "./_utils/ai-spend-since";

/**
 * One row for every calendar day from `start`'s to `end`'s in `timeZone`, a day without calls
 * included. Each day runs from that zone's midnight to the next.
 */
export const listDailyAiSpendBetween = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const rows = await prisma.$queryRaw<{ cost_usd: number | null; day: Date }[]>`
      SELECT days.day, SUM(ai_calls.cost_usd) AS cost_usd
      FROM generate_series(
        ${start}::date::timestamp,
        ${end}::date::timestamp,
        interval '1 day'
      ) AS days(day)
      LEFT JOIN ai_calls
        ON ai_calls.created_at >= days.day AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC'
        AND ai_calls.created_at
          < (days.day + interval '1 day') AT TIME ZONE ${timeZone} AT TIME ZONE 'UTC'
      GROUP BY days.day
      ORDER BY days.day
    `;

    return rows.map((row) => ({ costUsd: row.cost_usd ?? 0, day: row.day }));
  },
);

export async function listDailyAiSpend({ days, timeZone }: { days: number; timeZone: string }) {
  const since = await getAiSpendSince(days);

  return listDailyAiSpendBetween(
    getDateInTimeZone({ date: since, timeZone }),
    getDateInTimeZone({ date: new Date(), timeZone }),
    timeZone,
  );
}
