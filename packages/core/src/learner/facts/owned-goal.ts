import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";

/** Internal GET fact: the authenticated boundary supplies both primitive cache-key arguments. */
export async function readOwnedGoal(userId: string, goalId: string) {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  return prisma.goal.findFirst({ where: { id: goalId, userId } });
}
