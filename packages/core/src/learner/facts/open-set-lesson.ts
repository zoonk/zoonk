import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../../cache/tags";

/**
 * GET-only fact after ownership authorization: the path key of the next lesson the goal's open set
 * holds. Null with no set open or no lesson left in it.
 */
export async function readOpenSetLessonKey(userId: string, goalId: string): Promise<string | null> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId));

  const stop = await prisma.goalSetStop.findFirst({
    orderBy: { position: "asc" },
    select: { key: true },
    where: { kind: "lesson", set: { finishedAt: null, goalId }, status: "todo" },
  });

  return stop?.key ?? null;
}
