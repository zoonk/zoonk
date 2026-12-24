import "server-only";
import {
  registeredAnalyticsUserRelationWhere,
  registeredAnalyticsUserSql,
} from "@/data/stats/_utils/analytics-user-filter";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, sql } from "@zoonk/db";
import { type HistoryPeriod } from "@zoonk/utils/date-ranges";

/**
 * A learner skill keeps only its current state, so when it first reached a state comes from
 * PostHog's `Skill Level Changed`.
 */
export async function getMasteryTrend(
  start: Date,
  end: Date,
  period: HistoryPeriod,
  timeZone: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const dateBucketSql = getStatsTimestampBucketSql({
    column: sql`learner_skills.last_reviewed_at`,
    period,
    timeZone,
  });

  return prisma.$queryRaw<{ date: Date; mastered: number; solid: number }[]>`
      SELECT
        ${dateBucketSql} AS date,
        COUNT(*) FILTER (WHERE learner_skills.state = 'solid')::int AS solid,
        COUNT(*) FILTER (WHERE learner_skills.state = 'mastered')::int AS mastered
      FROM learner_skills
      JOIN users ON users.id = learner_skills.user_id
      WHERE
        ${registeredAnalyticsUserSql}
        AND learner_skills.state IN ('solid', 'mastered')
        AND learner_skills.last_reviewed_at >= ${range.start}
        AND learner_skills.last_reviewed_at <= ${range.end}
      GROUP BY 1
      ORDER BY 1 ASC
    `;
}

export async function countLearnerSkillsByState() {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.learnerSkill.groupBy({
    _count: { state: true },
    by: ["state"],
    orderBy: { state: "asc" },
    where: registeredAnalyticsUserRelationWhere,
  });

  return rows.map((row) => ({ count: row._count.state, state: row.state }));
}
