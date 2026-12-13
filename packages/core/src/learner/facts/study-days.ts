import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../../cache/tags";

/** GET-only fact after ownership authorization: the days the learner studied this goal. */
export async function readStudyDayCount(userId: string, goalId: string): Promise<number> {
  "use cache: private";

  cacheTag(getLearnerModelCacheTag(userId));

  return prisma.studySession.count({ where: { goalId, startedAt: { not: null }, userId } });
}
