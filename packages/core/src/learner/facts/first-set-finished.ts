import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../../cache/tags";

/** GET-only fact after ownership authorization: the goal has finished a set. */
export async function readFirstSetFinished(userId: string, goalId: string): Promise<boolean> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId));

  const set = await prisma.goalSet.findFirst({
    select: { id: true },
    where: { finishedAt: { not: null }, goalId },
  });

  return set !== null;
}
