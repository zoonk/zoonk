import "server-only";
import {
  registeredAnalyticsUserRelationWhere,
  registeredAnalyticsUserSql,
} from "@/data/stats/_utils/analytics-user-filter";
import { getStatsTimestampBucketSql } from "@/data/stats/_utils/stats-date-bucket";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma, queryRows, sql } from "@zoonk/db";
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

  return queryRows(
    sql`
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
    `,
    { date: "zoonk/day@1", mastered: "pg/int4@1", solid: "pg/int4@1" },
  );
}

export async function countLearnerSkillsByState() {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.orm.public.LearnerSkill.where(registeredAnalyticsUserRelationWhere)
    .groupBy("state")
    .orderBy((skill) => skill.state.asc())
    .aggregate((aggregate) => ({ count: aggregate.count() }));
}
