import { type DailyProgress, type Filter, countRows, prisma } from "@zoonk/db";

export type TotalLearningDaysData = { learningDays: number };

export type TotalLearningTimeData = { totalLearningSeconds: number };

type TotalLessonsCompletedData = { totalLessonCompletions: number };

/** Internal query: caller must authorize userId first. */
export function getUserProgress({ userId }: { userId: string }) {
  return prisma.orm.public.UserProgress.where({ userId }).first();
}

/** Time and answer attempts alone do not create a learning day: finishing something does. */
export const LEARNING_DAY_WHERE: Filter<"DailyProgress"> = (day) => day.lessonsCompleted.gt(0);

export function isLearningDay(day: Pick<DailyProgress, "lessonsCompleted">): boolean {
  return day.lessonsCompleted > 0;
}

export async function getTotalLearningDays({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningDaysData> {
  const learningDays = await countRows(
    prisma.orm.public.DailyProgress.where(LEARNING_DAY_WHERE).where({ userId }),
  );

  return { learningDays };
}

export async function getTotalLearningTime({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningTimeData> {
  const result = await prisma.orm.public.DailyProgress.where({ userId }).aggregate((aggregate) => ({
    seconds: aggregate.sum("timeSpentSeconds"),
  }));

  return { totalLearningSeconds: result.seconds ?? 0 };
}

export async function getTotalLessonsCompleted({
  userId,
}: {
  userId: string;
}): Promise<TotalLessonsCompletedData> {
  const result = await prisma.orm.public.DailyProgress.where({ userId }).aggregate((aggregate) => ({
    lessons: aggregate.sum("lessonsCompleted"),
  }));

  return { totalLessonCompletions: result.lessons ?? 0 };
}
