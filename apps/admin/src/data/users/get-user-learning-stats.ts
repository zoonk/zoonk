import "server-only";
import { getLearnerActivityDaysSql } from "@/data/stats/_utils/learner-activity";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type LearningEvent, and, prisma, queryRows, sql } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";

type ActivityKindTotals = {
  completedActivities: number;
  durationSampleCount: number;
  totalDurationSeconds: number;
};

export type UserLearningKindStat = {
  avgDurationSeconds: number | null;
  completedActivities: number;
  kind: string;
  totalDurationSeconds: number;
};

export async function getUserLearningTotals(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [totals] = await queryRows(
    sql`
    SELECT COALESCE(SUM(lessons_completed), 0)::int AS "completedLessons",
      COUNT(*)::int AS "learningDays",
      COALESCE(SUM(time_spent_seconds), 0)::int AS "totalLearningSeconds"
    FROM (${getLearnerActivityDaysSql()}) days
    WHERE days.user_id = ${userId}::uuid
  `,
    { completedLessons: "pg/int4@1", learningDays: "pg/int4@1", totalLearningSeconds: "pg/int4@1" },
  );

  return totals ?? { completedLessons: 0, learningDays: 0, totalLearningSeconds: 0 };
}

export async function listUserActivityKinds(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const completedActivities = await prisma.orm.public.LearningEvent.where((row) =>
    and(row.endedAt.isNotNull(), row.kind.neq("session"), row.userId.eq(userId)),
  ).all();

  return buildActivityKindStats(completedActivities);
}

type Finish = { kind: string; seconds: number };

/** A study block settles once but can write a row per part (a capsule, a placement question), so those rows are one finish. */
function getFinishKey(row: LearningEvent): string {
  const blockId = getString(row.contentIds, "studySessionBlockId");
  return blockId ? `${blockId}:${row.endedAt?.toISOString()}` : row.id;
}

function groupFinishes(rows: LearningEvent[]): Finish[] {
  const finishes = new Map<string, Finish>();

  for (const row of rows) {
    const key = getFinishKey(row);
    const finish = finishes.get(key);

    finishes.set(key, {
      kind: finish?.kind ?? row.lessonKind ?? row.kind,
      seconds: (finish?.seconds ?? 0) + row.seconds,
    });
  }

  return [...finishes.values()];
}

function buildActivityKindStats(rows: LearningEvent[]): UserLearningKindStat[] {
  const grouped = new Map<string, ActivityKindTotals>();

  for (const { kind, seconds } of groupFinishes(rows)) {
    const totals = grouped.get(kind) ?? {
      completedActivities: 0,
      durationSampleCount: 0,
      totalDurationSeconds: 0,
    };

    grouped.set(kind, {
      completedActivities: totals.completedActivities + 1,
      // A completion can record zero seconds when another sitting already accounted for its time.
      durationSampleCount: totals.durationSampleCount + (seconds === 0 ? 0 : 1),
      totalDurationSeconds: totals.totalDurationSeconds + seconds,
    });
  }

  return Array.from(grouped, ([kind, totals]) => ({
    avgDurationSeconds:
      totals.durationSampleCount === 0
        ? null
        : Math.round(totals.totalDurationSeconds / totals.durationSampleCount),
    completedActivities: totals.completedActivities,
    kind,
    totalDurationSeconds: totals.totalDurationSeconds,
  })).toSorted(
    (first, second) =>
      second.completedActivities - first.completedActivities ||
      first.kind.localeCompare(second.kind),
  );
}
