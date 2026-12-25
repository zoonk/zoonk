import { type DailyProgress, type Filter, db } from "@zoonk/db";

/** Internal query: caller must authorize userId first. */
export function getUserProgress({ userId }: { userId: string }) {
  return db.query.userProgress.findFirst({ where: { userId } }).then((row) => row ?? null);
}

/** Time and answer attempts alone do not create a learning day: finishing something does. */
export const LEARNING_DAY_WHERE = { lessonsCompleted: { gt: 0 } } satisfies Filter<"dailyProgress">;

export function isLearningDay(day: Pick<DailyProgress, "lessonsCompleted">): boolean {
  return day.lessonsCompleted > 0;
}
