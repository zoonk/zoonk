import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { registeredAnalyticsUserSql } from "@/data/stats/_utils/analytics-user-filter";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { prisma } from "@zoonk/db";

type PeriodLearners = { active: number; finishers: number; repeat: number };

export const getPeriodActiveLearners = cacheAdminData(async (start: Date, end: Date) => {
  const [learners] = await prisma.$queryRaw<[PeriodLearners]>`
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
  `;

  return learners;
});
