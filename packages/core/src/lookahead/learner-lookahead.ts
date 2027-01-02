import "server-only";
import { db } from "@zoonk/db";
import { io } from "next/cache";
import { type EntitlementTier } from "../entitlements/contract";
import { type Plus, findPlus } from "../plus/find-plus";

/** Whether somebody has Plus for a goal. A page passes `readPlus`; anything else asks again. */
export type PlusReader = (userId: string, goalId: string) => Promise<Plus | null>;

export async function findGoalPlus(userId: string, goalId: string): Promise<Plus | null> {
  await io();
  return findPlus({ now: new Date(), subject: { goalId }, userId });
}

/** Workflow bridge: userId must be the owner of the workflow's authorized goal. */
export async function getLearnerTier({
  goalId,
  readPlus = findGoalPlus,
  userId,
}: {
  goalId: string;
  readPlus?: PlusReader;
  userId: string;
}): Promise<EntitlementTier> {
  const [user, plus] = await Promise.all([
    db.query.users.findFirst({ columns: { isAnonymous: true }, where: { id: userId } }),
    readPlus(userId, goalId),
  ]);

  if (!user || user.isAnonymous) {
    return "guest";
  }

  return plus ? "plus" : "free";
}

export type GoalLearner = { isGuest: boolean; userId: string };

/**
 * The goal's learner as it is now: a guest who makes an account while their goal's run goes on
 * owns the goal as that account. Workflow bridge: goalId must be the workflow's authorized goal.
 */
export async function readGoalLearner(goalId: string): Promise<GoalLearner | null> {
  const goal = await db.query.goals.findFirst({
    columns: {},
    where: { id: goalId },
    with: { user: { columns: { id: true, isAnonymous: true } } },
  });

  return goal ? { isGuest: goal.user.isAnonymous, userId: goal.user.id } : null;
}
