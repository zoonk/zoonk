import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { type Plus } from "../../plus/find-plus";
import { CURRENT_GOAL, pickCover } from "../../plus/pick-cover";
import { type Cover, findCovers } from "../../teams/cover/find-covers";
import { getRequestInstant } from "./request-instant";
import { readActiveSubscription } from "./subscription";

/** GET-only fact: the companies that pay for what this person learns alone. */
export async function readCovers(userId: string): Promise<Cover[]> {
  "use cache: private";

  cacheTag(getUserSubscriptionCacheTag(userId));

  return findCovers(prisma, { now: await getRequestInstant(), userId });
}

/** The company whose uses count for this person, or null when their own do. */
export function toPayerId(plus: Plus | null): string | null {
  return plus?.kind === "company" ? plus.organizationId : null;
}

/** GET-only: `findPlus` for a page. Without a goal, it's for the one they're on. */
export async function readPlus(userId: string, goalId?: string): Promise<Plus | null> {
  "use cache: private";

  cacheTag(getUserSubscriptionCacheTag(userId), getGoalsCacheTag(userId));

  const [own, covers] = await Promise.all([readActiveSubscription(userId), readCovers(userId)]);

  if (own) {
    return { kind: "own" };
  }

  const cover = await pickCover(prisma, {
    covers,
    subject: goalId ? { goalId } : CURRENT_GOAL,
    userId,
  });

  return cover && { kind: "company", organizationId: cover.organizationId };
}
