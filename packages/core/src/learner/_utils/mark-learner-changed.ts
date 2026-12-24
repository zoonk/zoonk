import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";
import {
  lockLearner,
  markLockedPlanInputsChanged,
  markPlanInputsChanged,
} from "@zoonk/db/learner-writes";
import {
  type PlanInputRoots,
  resolvePlanInputDependents,
} from "../../plans/_utils/plan-input-dependencies";

/** Call once before domain writes in the owning transaction; acquires plan locks before the learner lock. */
export async function markLearnerChanged(
  tx: TransactionClient,
  {
    goalIds,
    lockPlanIds = [],
    planInputs = false,
    userId,
  }: {
    goalIds?: readonly string[];
    lockPlanIds?: readonly string[];
    planInputs?: boolean;
    userId: string;
  },
): Promise<void> {
  if (planInputs) {
    await markPlanInputsChanged(tx, { goalIds, userIds: [userId] });
  }

  await lockLearner(tx, { lockPlanIds: planInputs ? [] : lockPlanIds, userId });
}

/** In id order, so writers that lock several plans wait for each other instead of deadlocking. */
export async function lockPlans(tx: TransactionClient, planIds: readonly string[]) {
  return queryRows(
    sql`
    SELECT plan.id, goal.user_id AS "userId" FROM plans AS plan
    JOIN goals AS goal ON goal.id = plan.goal_id
    WHERE plan.id = ANY(${[...planIds]}::uuid[])
    ORDER BY plan.id FOR UPDATE OF plan
  `,
    { id: "pg/text@1", userId: "pg/text@1" },
    tx,
  );
}

/** For a write that takes content away from the plans reading it, or gives it back. */
export async function markReadingPlansChanged(
  tx: TransactionClient,
  roots: PlanInputRoots,
): Promise<void> {
  const planIds = await resolvePlanInputDependents(tx, roots);
  await lockPlans(tx, planIds);
  await markLockedPlanInputsChanged(tx, { planIds });
}

/** Locks learners in id order after their plans to avoid deadlocks between shared-content writers. */
export async function markPlansChanged(
  tx: TransactionClient,
  { planIds }: { planIds: readonly string[] },
): Promise<void> {
  if (planIds.length === 0) {
    return;
  }

  const plans = await lockPlans(tx, planIds);
  await markLockedPlanInputsChanged(tx, { planIds: plans.map((plan) => plan.id) });
  const userIds = [...new Set(plans.map((plan) => plan.userId))].toSorted();

  await queryRows(
    sql`
    SELECT id FROM users
    WHERE id = ANY(${userIds}::uuid[])
    ORDER BY id FOR UPDATE
  `,
    {},
    tx,
  );
}
