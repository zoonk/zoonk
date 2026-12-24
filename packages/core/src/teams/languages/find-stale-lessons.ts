import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type TeachableLesson } from "../trainings/find-teachable-course";

/** When the screens each lesson has now were written. */
export async function readWrittenAt(
  db: TransactionClient,
  lessonIds: readonly string[],
): Promise<Map<string, Date>> {
  const steps = await db.step.groupBy({
    _max: { createdAt: true },
    by: ["lessonId"],
    where: { lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  return new Map(
    steps.flatMap(({ _max, lessonId }) => (_max.createdAt ? [[lessonId, _max.createdAt]] : [])),
  );
}

/**
 * The lessons of another language whose twin was written after them, by their place. Null when the two courses no
 * longer have the same lessons, and only a new one says the same.
 */
export async function findStaleLessons(
  db: TransactionClient,
  { first, other }: { first: readonly TeachableLesson[]; other: readonly TeachableLesson[] },
): Promise<string[] | null> {
  if (first.length !== other.length) {
    return null;
  }

  const written = await readWrittenAt(
    db,
    [...first, ...other].map(({ id }) => id),
  );

  return other.flatMap(({ id }, place) => {
    const mine = written.get(id);
    const theirs = written.get(first[place]?.id ?? "");
    return mine && theirs && theirs > mine ? [id] : [];
  });
}
