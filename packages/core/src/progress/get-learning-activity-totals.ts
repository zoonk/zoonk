import "server-only";
import { prisma } from "@zoonk/db";
import {
  type ProgressHistoryOptions,
  readLifetimeDailyProgress,
} from "./_utils/daily-progress-rows";
import { getProgressSession } from "./_utils/progress-cache";
import { LEARNING_DAY_WHERE, isLearningDay } from "./progress-metrics";

export type LearningActivityTotals = {
  learningDays: number;
  totalLessonCompletions: number;
  totalLearningSeconds: number;
};

async function findLearningActivityTotals({
  history,
  userId,
}: ProgressHistoryOptions & { userId: string }): Promise<LearningActivityTotals> {
  if (history === "lifetime") {
    const rows = await readLifetimeDailyProgress(userId);

    return {
      learningDays: rows.filter((row) => isLearningDay(row)).length,
      totalLearningSeconds: rows.reduce((sum, row) => sum + row.timeSpentSeconds, 0),
      totalLessonCompletions: rows.reduce((sum, row) => sum + row.lessonsCompleted, 0),
    };
  }

  const [learningDays, { _sum: sums }] = await Promise.all([
    prisma.dailyProgress.count({ where: { ...LEARNING_DAY_WHERE, userId } }),
    prisma.dailyProgress.aggregate({
      _sum: { lessonsCompleted: true, timeSpentSeconds: true },
      where: { userId },
    }),
  ]);

  return {
    learningDays,
    totalLearningSeconds: sums.timeSpentSeconds ?? 0,
    totalLessonCompletions: sums.lessonsCompleted ?? 0,
  };
}

/** Returns null without a session; never loads the daily calendar rows by default. */
export async function getLearningActivityTotals({
  history,
}: ProgressHistoryOptions = {}): Promise<LearningActivityTotals | null> {
  "use cache: private";

  const session = await getProgressSession();

  return session ? findLearningActivityTotals({ history, userId: session.user.id }) : null;
}
