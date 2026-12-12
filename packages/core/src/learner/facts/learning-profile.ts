import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { currentGoal, isListedGoal } from "../../goals/_utils/current-goal";
import { readOwnedGoal } from "./owned-goal";

/** Internal GET fact; the public capability derives the actor, including for a guest. */
export async function readLearningProfile(userId: string) {
  "use cache: private";

  cacheTag(getLearningProfileCacheTag(userId));

  return prisma.userLearningProfile.findUnique({ where: { userId } });
}

export async function readLearnerGoals(userId: string) {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId));

  return prisma.goal.findMany({ orderBy: { createdAt: "asc" }, where: { userId } });
}

export async function readCurrentGoal(userId: string) {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearningProfileCacheTag(userId));

  const profile = await readLearningProfile(userId);

  if (profile?.activeGoalId) {
    const selected = await readOwnedGoal(userId, profile.activeGoalId);

    if (!selected) {
      return { status: "notFound" as const };
    }

    if (isListedGoal(selected)) {
      return { goal: selected, status: "ready" as const };
    }
  }

  const goal = currentGoal({ goals: await readLearnerGoals(userId) });

  return goal ? { goal, status: "ready" as const } : { status: "noGoal" as const };
}

export async function readActiveGoal(userId: string) {
  const current = await readCurrentGoal(userId);
  return current.goal ?? null;
}
