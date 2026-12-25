import "server-only";
import { db, eq, matching, sum, tables } from "@zoonk/db";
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
      totalLearningSeconds: rows.reduce((seconds, row) => seconds + row.timeSpentSeconds, 0),
      totalLessonCompletions: rows.reduce((lessons, row) => lessons + row.lessonsCompleted, 0),
    };
  }

  const { dailyProgress } = tables;

  const [learningDays, [total]] = await Promise.all([
    db.$count(dailyProgress, matching.dailyProgress({ ...LEARNING_DAY_WHERE, userId })),
    db
      .select({
        lessons: sum(dailyProgress.lessonsCompleted).mapWith(Number),
        seconds: sum(dailyProgress.timeSpentSeconds).mapWith(Number),
      })
      .from(dailyProgress)
      .where(eq(dailyProgress.userId, userId)),
  ]);

  return {
    learningDays,
    totalLearningSeconds: total?.seconds ?? 0,
    totalLessonCompletions: total?.lessons ?? 0,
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
