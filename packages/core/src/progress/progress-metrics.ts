import { type DailyProgress, prisma } from "@zoonk/db";

export type TotalLearningDaysData = { learningDays: number };

export type TotalLearningTimeData = { totalLearningSeconds: number };

type TotalLessonsCompletedData = { totalLessonCompletions: number };

/** Internal query: caller must authorize userId first. */
export function getUserProgress({ userId }: { userId: string }) {
  return prisma.userProgress.findUnique({ where: { userId } });
}

/** Time and answer attempts alone do not create a learning day: finishing something does. */
export const LEARNING_DAY_WHERE = { lessonsCompleted: { gt: 0 } };

export function isLearningDay(day: Pick<DailyProgress, "lessonsCompleted">): boolean {
  return day.lessonsCompleted > 0;
}

export async function getTotalLearningDays({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningDaysData> {
  const learningDays = await prisma.dailyProgress.count({
    where: { ...LEARNING_DAY_WHERE, userId },
  });

  return { learningDays };
}

export async function getTotalLearningTime({
  userId,
}: {
  userId: string;
}): Promise<TotalLearningTimeData> {
  const result = await prisma.dailyProgress.aggregate({
    _sum: { timeSpentSeconds: true },
    where: { userId },
  });

  return { totalLearningSeconds: result._sum.timeSpentSeconds ?? 0 };
}

export async function getTotalLessonsCompleted({
  userId,
}: {
  userId: string;
}): Promise<TotalLessonsCompletedData> {
  const result = await prisma.dailyProgress.aggregate({
    _sum: { lessonsCompleted: true },
    where: { userId },
  });

  return { totalLessonCompletions: result._sum.lessonsCompleted ?? 0 };
}
