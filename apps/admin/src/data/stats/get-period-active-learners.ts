import "server-only";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, foundRow, sql } from "@zoonk/db";

type PeriodLearners = { active: number; finishers: number; repeat: number };

export async function getPeriodActiveLearners(start: Date, end: Date) {
  "use cache: private";
  await requireAdminRouteAccess();

  const { rows } = await db.execute<PeriodLearners>(sql`
    SELECT
      COUNT(*)::int AS active,
      COUNT(*) FILTER (WHERE studied.days >= 2)::int AS repeat,
      COUNT(*) FILTER (WHERE studied.finished)::int AS finishers
    FROM (
      SELECT days.user_id, COUNT(*) AS days, BOOL_OR(days.lessons_completed > 0) AS finished
      FROM (${getLearnerActivityDaysSql({ end, start })}) days
      JOIN users ON users.id = days.user_id
      WHERE ${registeredAnalyticsUserSql}
      GROUP BY days.user_id
    ) studied
  `);

  return foundRow(rows);
}
