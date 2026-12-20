import "server-only";
import { prisma } from "@zoonk/db";
import { findActiveSubscription } from "../auth/subscription";
import { type EntitlementTier } from "../entitlements/contract";

/** Workflow bridge: userId must be the owner of the workflow's authorized goal. */
export async function getLearnerTier(
  userId: string,
  readSubscription: typeof findActiveSubscription = findActiveSubscription,
): Promise<EntitlementTier> {
  const [user, subscription] = await Promise.all([
    prisma.user.findUnique({ select: { isAnonymous: true }, where: { id: userId } }),
    readSubscription(userId),
  ]);

  if (!user || user.isAnonymous) {
    return "guest";
  }

  return subscription ? "plus" : "free";
}

export type GoalLearner = { isGuest: boolean; userId: string };

/**
 * The goal's learner as it is now: a guest who makes an account while their goal's run goes on
 * owns the goal as that account. Workflow bridge: goalId must be the workflow's authorized goal.
 */
export async function readGoalLearner(goalId: string): Promise<GoalLearner | null> {
  const goal = await prisma.goal.findUnique({
    select: { user: { select: { id: true, isAnonymous: true } } },
    where: { id: goalId },
  });

  return goal && { isGuest: goal.user.isAnonymous, userId: goal.user.id };
}
