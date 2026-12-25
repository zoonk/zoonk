import { type DailyProgress, type Filter, db, eq, matching, sum, tables } from "@zoonk/db";

export type TotalLearningDaysData = { learningDays: number };

export type TotalLearningTimeData = { totalLearningSeconds: number };

type TotalLessonsCompletedData = { totalLessonCompletions: number };

/** Internal query: caller must authorize userId first. */
export function getUserProgress({ userId }: { userId: string }) {
  return db.query.userProgress.findFirst({ where: { userId } }).then((row) => row ?? null);
}

/** Time and answer attempts alone do not create a learning day: finishing something does. */
export const LEARNING_DAY_WHERE = { lessonsCompleted: { gt: 0 } } satisfies Filter<"dailyProgress">;

export function isLearningDay(day: Pick<DailyProgress, "lessonsCompleted">): boolean {
  return day.lessonsCompleted > 0;
}

export async function getTotalLearningDays({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningDaysData> {
  const learningDays = await db.$count(
    tables.dailyProgress,
    matching.dailyProgress({ ...LEARNING_DAY_WHERE, userId }),
  );

  return { learningDays };
}

export async function getTotalLearningTime({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningTimeData> {
  const [total] = await db
    .select({ seconds: sum(tables.dailyProgress.timeSpentSeconds).mapWith(Number) })
    .from(tables.dailyProgress)
    .where(eq(tables.dailyProgress.userId, userId));

  return { totalLearningSeconds: total?.seconds ?? 0 };
}

export async function getTotalLessonsCompleted({
  userId,
}: {
  userId: string;
}): Promise<TotalLessonsCompletedData> {
  const [total] = await db
    .select({ lessons: sum(tables.dailyProgress.lessonsCompleted).mapWith(Number) })
    .from(tables.dailyProgress)
    .where(eq(tables.dailyProgress.userId, userId));

  return { totalLessonCompletions: total?.lessons ?? 0 };
}
