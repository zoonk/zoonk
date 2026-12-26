import { type Filter, type Lesson, type TransactionClient } from "@zoonk/db";

/** Our checks took it away, so nobody can open it until it's written again. One a merge replaced still opens. */
export function isSetAside({
  contentStatus,
  setAsideAt,
}: Pick<Lesson, "contentStatus" | "setAsideAt">): boolean {
  return setAsideAt !== null && contentStatus !== "completed";
}

export const OPENS = {
  OR: [{ contentStatus: "completed" }, { setAsideAt: { isNull: true } }],
} satisfies Filter<"lessons">;

/** Which of these were set aside, by how long each would have been. */
export async function findSetAside(
  tx: TransactionClient,
  lessonIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  const lessons =
    lessonIds.length === 0
      ? []
      : await tx.query.lessons.findMany({
          columns: { estimatedMinutes: true, id: true },
          where: { id: { in: [...new Set(lessonIds)] }, NOT: OPENS },
        });

  return new Map(lessons.map(({ estimatedMinutes, id }) => [id, estimatedMinutes]));
}
