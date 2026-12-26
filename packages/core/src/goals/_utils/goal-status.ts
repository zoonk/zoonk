import "server-only";
import { type GoalStatus, type TransactionClient, matching, tables } from "@zoonk/db";
import { countActiveGoalsLeft, isSponsoredGoal } from "../../entitlements/_utils/active-goals-left";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { type AllowanceLimit } from "../../entitlements/contract";
import { getActiveGoalLimit } from "../../entitlements/limits";
import { fallbackGoalId } from "./current-goal";

export class ActiveGoalLimitError extends Error {
  readonly limit: AllowanceLimit;

  constructor(limit: AllowanceLimit) {
    super("The learner's active goals are at their plan's limit.");
    this.name = "ActiveGoalLimitError";
    this.limit = limit;
  }
}

export async function findActiveGoalLimit({
  db,
  goalId,
  userId,
}: {
  db?: TransactionClient;
  goalId: string;
  userId: string;
}): Promise<AllowanceLimit | null> {
  const [viewer, sponsored] = await Promise.all([
    getEntitlementViewerFor(userId, db, { goalId }),
    isSponsoredGoal({ db, goalId, userId }),
  ]);

  const limit = viewer ? getActiveGoalLimit(viewer.tier) : null;

  if (!viewer || limit === null || sponsored) {
    return null;
  }

  const left = await countActiveGoalsLeft({ db, exceptGoalId: goalId, tier: viewer.tier, userId });

  return left === 0 ? { limit, period: "total", resource: "activeGoals", tier: viewer.tier } : null;
}

export async function moveActiveGoalAway({
  goalId,
  status,
  tx,
  userId,
}: {
  goalId: string;
  status: GoalStatus;
  tx: TransactionClient;
  userId: string;
}): Promise<number> {
  if (status !== "archived" && status !== "completed") {
    return 0;
  }

  const person = await tx.query.brandPeople.findFirst({
    columns: { organizationId: true },
    where: { currentGoalId: goalId, userId },
  });

  if (person) {
    const { organizationId } = person;
    const currentGoalId = await fallbackGoalId(tx, userId, organizationId);

    if (currentGoalId === goalId) {
      return 0;
    }

    const result = await tx
      .update(tables.brandPeople)
      .set({ currentGoalId })
      .where(matching.brandPeople({ currentGoalId: goalId, organizationId, userId }));

    return result.rowCount ?? 0;
  }

  const activeGoalId = await fallbackGoalId(tx, userId);

  if (activeGoalId === goalId) {
    return 0;
  }

  const moved = await tx
    .update(tables.userLearningProfiles)
    .set({ activeGoalId })
    .where(matching.userLearningProfiles({ activeGoalId: goalId, userId }));

  return moved.rowCount ?? 0;
}

export function refuseOverLimit(error: unknown): { limit: AllowanceLimit; status: "limitReached" } {
  if (error instanceof ActiveGoalLimitError) {
    return { limit: error.limit, status: "limitReached" };
  }

  throw error;
}
