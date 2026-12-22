import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../../cache/tags";

/** GET-only fact after ownership authorization: the local days the learner finished something for this goal. */
export async function readStudyDayCount(userId: string, goalId: string): Promise<number> {
  "use cache: private";

  cacheTag(getLearnerModelCacheTag(userId));

  const days = await prisma.learningEvent.groupBy({
    by: ["localDate"],
    where: { endedAt: { not: null }, goalId, userId },
  });

  return days.length;
}
