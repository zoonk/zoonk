import { type DailyProgress, prisma } from "@zoonk/db";

/** Internal query: caller must authorize userId first. */
export function getUserProgress({ userId }: { userId: string }) {
  return prisma.userProgress.findUnique({ where: { userId } });
}

/** Time and answer attempts alone do not create a learning day: finishing something does. */
export const LEARNING_DAY_WHERE = { lessonsCompleted: { gt: 0 } };

export function isLearningDay(day: Pick<DailyProgress, "lessonsCompleted">): boolean {
  return day.lessonsCompleted > 0;
}
