import "server-only";
import { param, preparedRead, prisma, related } from "@zoonk/db";
import { findActiveSubscription } from "../auth/subscription";
import { type EntitlementTier } from "../entitlements/contract";

const readGuestFlag = preparedRead({ userId: param.uuid }, (values) =>
  prisma.orm.public.User.where({ id: values.userId }).select("isAnonymous").prepared.first(),
);

/** Workflow bridge: userId must be the owner of the workflow's authorized goal. */
export async function getLearnerTier(
  userId: string,
  readSubscription: typeof findActiveSubscription = findActiveSubscription,
): Promise<EntitlementTier> {
  const [user, subscription] = await Promise.all([
    readGuestFlag({ userId }),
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("id")
    .include("user", (userRow) => userRow.select("id", "isAnonymous"))
    .first();

  if (!goal) {
    return null;
  }

  const user = related(goal.user);
  return { isGuest: user.isAnonymous, userId: user.id };
}
