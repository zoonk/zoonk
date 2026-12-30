import "server-only";
import { db, inArray, sql, tables } from "@zoonk/db";

export type LessonCounts = { finished: number; opened: number; wentOn: number };

export const NO_COUNTS: LessonCounts = { finished: 0, opened: 0, wentOn: 0 };

/** How far visitors got in each lesson, since it went on the page. */
export async function readLessonCounts(
  lessonIds: readonly string[],
): Promise<ReadonlyMap<string, LessonCounts>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const { brandLessonDays } = tables;

  const rows = await db
    .select({
      finished: sql<number>`sum(${brandLessonDays.finished})::int`,
      lessonId: brandLessonDays.lessonId,
      opened: sql<number>`sum(${brandLessonDays.opened})::int`,
      wentOn: sql<number>`sum(${brandLessonDays.wentOn})::int`,
    })
    .from(brandLessonDays)
    .where(inArray(brandLessonDays.lessonId, [...lessonIds]))
    .groupBy(brandLessonDays.lessonId);

  return new Map(rows.map(({ lessonId, ...counts }) => [lessonId, counts]));
}
