import "server-only";
import { runResultSchema } from "../../../practice/practice-run";
import { type OwnDb } from "../../access/own-db";

/**
 * By the work of each course they practiced, the lessons their last practice says they missed: the rest are ones they
 * know. It's on their own practices, which the company never reads, and all of them are read together. A work that
 * no practice says it of isn't there.
 */
export async function findMissed(
  db: OwnDb,
  workIds: readonly string[],
): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  if (workIds.length === 0) {
    return new Map();
  }

  const runs = await db.practiceRun.findMany({
    orderBy: [{ endedAt: "desc" }, { id: "desc" }],
    where: { endedAt: { not: null }, workId: { in: [...workIds] } },
  });

  const reviews = runs.flatMap(({ result, workId }) => {
    const { review } = runResultSchema.parse(result ?? {});
    return workId && review ? [{ review, workId }] : [];
  });

  return new Map(
    [...Map.groupBy(reviews, ({ workId }) => workId)].flatMap(([workId, [last]]) =>
      last?.review.knowsTheRest
        ? [[workId, new Set(last.review.lessons.map(({ lessonId }) => lessonId))] as const]
        : [],
    ),
  );
}
