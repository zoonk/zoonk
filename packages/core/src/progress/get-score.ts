import "server-only";
import { db, matching, sum, tables } from "@zoonk/db";
import {
  type ProgressHistoryOptions,
  dailyProgressInWindow,
  readLifetimeDailyProgress,
} from "./_utils/daily-progress-rows";
import { getProgressSession } from "./_utils/progress-cache";
import { getRequestProgressDateContext } from "./get-request-date-context";
import { getScoreDateRange } from "./score-date-range";
import {
  type ScorePerformance,
  getCombinedScorePerformance,
  getScorePerformance,
} from "./score-performance";

async function findScore({
  endDate,
  startDate,
  userId,
}: {
  endDate: Date;
  startDate: Date;
  userId: string;
}): Promise<ScorePerformance | null> {
  const { dailyProgress } = tables;

  const [answers] = await db
    .select({
      correct: sum(dailyProgress.correctAnswers).mapWith(Number),
      incorrect: sum(dailyProgress.incorrectAnswers).mapWith(Number),
    })
    .from(dailyProgress)
    .where(matching.dailyProgress({ date: { gte: startDate, lte: endDate }, userId }));

  return getScorePerformance({
    correctAnswers: answers?.correct ?? 0,
    incorrectAnswers: answers?.incorrect ?? 0,
  });
}

/** Uses exactly 90 learner-local dates; null without answers or a session. */
export async function getScore({
  history,
}: ProgressHistoryOptions = {}): Promise<ScorePerformance | null> {
  "use cache: private";

  const [session, dateContext] = await Promise.all([
    getProgressSession(),
    getRequestProgressDateContext(),
  ]);

  if (!session) {
    return null;
  }

  const dateRange = getScoreDateRange({
    now: dateContext.currentInstant,
    timeZone: dateContext.timeZone,
  });

  if (history === "lifetime") {
    const rows = dailyProgressInWindow({
      ...dateRange,
      rows: await readLifetimeDailyProgress(session.user.id),
    });

    return getCombinedScorePerformance(rows);
  }

  return findScore({ ...dateRange, userId: session.user.id });
}
