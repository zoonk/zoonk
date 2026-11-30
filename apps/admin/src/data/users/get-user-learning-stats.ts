import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type LearningEvent, prisma } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";

type LessonKindTotals = {
  completedLessons: number;
  durationSampleCount: number;
  totalDurationSeconds: number;
};

export type UserLearningKindStat = {
  avgDurationSeconds: number | null;
  completedLessons: number;
  kind: string;
  totalDurationSeconds: number;
};

/** A learner's totals, counted from their days with study in them. */
export const getUserLearningTotals = cacheAdminData(async (userId: string) => {
  const totals = await prisma.dailyProgress.aggregate({
    _count: { id: true },
    _sum: { lessonsCompleted: true, timeSpentSeconds: true },
    where: { lessonsCompleted: { gt: 0 }, userId },
  });

  return {
    completedLessons: totals._sum.lessonsCompleted ?? 0,
    learningDays: totals._count.id,
    totalLearningSeconds: totals._sum.timeSpentSeconds ?? 0,
  };
});

/** Everything they finished counts as a lesson, reviews, practice and calls included; a study session only holds those. */
export const listUserLessonKinds = cacheAdminData(async (userId: string) => {
  const completedLessons = await prisma.learningEvent.findMany({
    where: { endedAt: { not: null }, kind: { not: "session" }, userId },
  });

  return buildLessonKindStats(completedLessons);
});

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

function buildLessonKindStats(rows: LearningEvent[]): UserLearningKindStat[] {
  const grouped = new Map<string, LessonKindTotals>();

  for (const { kind, seconds } of groupFinishes(rows)) {
    const totals = grouped.get(kind) ?? {
      completedLessons: 0,
      durationSampleCount: 0,
      totalDurationSeconds: 0,
    };

    grouped.set(kind, {
      completedLessons: totals.completedLessons + 1,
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
    completedLessons: totals.completedLessons,
    kind,
    totalDurationSeconds: totals.totalDurationSeconds,
  })).toSorted(
    (first, second) =>
      second.completedLessons - first.completedLessons || first.kind.localeCompare(second.kind),
  );
}
