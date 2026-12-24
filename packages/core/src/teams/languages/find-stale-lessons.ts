import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type Brief } from "../trainings/brief";
import { type TeachableLesson } from "../trainings/find-teachable-course";

type Edited = Pick<Brief, "editedAt">;

/** When each was written, or corrected by hand since. */
export async function readChangedAt(
  db: TransactionClient,
  { editedAt, lessonIds }: Edited & { lessonIds: readonly string[] },
): Promise<Map<string, Date>> {
  const steps = await db.step.groupBy({
    _max: { createdAt: true },
    by: ["lessonId"],
    where: { lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  return new Map(
    steps.flatMap(({ _max: { createdAt }, lessonId }) => {
      const edited = new Date(editedAt[lessonId] ?? 0);
      return createdAt ? [[lessonId, edited > createdAt ? edited : createdAt] as const] : [];
    }),
  );
}

/**
 * Those whose twin in the first language says something newer, and since when. Null when the lessons aren't the
 * same ones anymore, as after one was added.
 */
export async function findStaleLessons(
  db: TransactionClient,
  {
    editedAt,
    first,
    other,
  }: Edited & { first: readonly TeachableLesson[]; other: readonly TeachableLesson[] },
): Promise<{ id: string; since: Date }[] | null> {
  if (first.length !== other.length) {
    return null;
  }

  const changedAt = await readChangedAt(db, {
    editedAt,
    lessonIds: [...first, ...other].map(({ id }) => id),
  });

  return other.flatMap(({ id }, place) => {
    const mine = changedAt.get(id);
    const since = changedAt.get(first[place]?.id ?? "");
    return mine && since && since > mine ? [{ id, since }] : [];
  });
}
