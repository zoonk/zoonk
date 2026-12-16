import "server-only";
import { type Sql, sql } from "@zoonk/db";
import {
  type LearnerWriteTransaction,
  lockLearner,
  markLockedPlanInputsChanged,
  markPlanInputsChanged,
} from "@zoonk/db/learner-writes";

/** Call once before domain writes in the owning transaction; acquires plan locks before the learner lock. */
export async function markLearnerChanged(
  tx: LearnerWriteTransaction,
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

function selectLockedPlans(planIds: readonly string[]): Sql {
  return sql`
    SELECT plan.id, goal.user_id AS "userId" FROM plans AS plan
    JOIN goals AS goal ON goal.id = plan.goal_id
    WHERE plan.id = ANY(${[...planIds]}::uuid[])
    ORDER BY plan.id FOR UPDATE OF plan
  `;
}

async function lockDependentPlans(tx: LearnerWriteTransaction, planIds: readonly string[]) {
  return tx.$queryRaw<{ id: string; userId: string }[]>`${selectLockedPlans(planIds)}`;
}

/** Locks learners in id order after their plans to avoid deadlocks between shared-content writers. */
export async function markPlansChanged(
  tx: LearnerWriteTransaction,
  { planIds }: { planIds: readonly string[] },
): Promise<void> {
  if (planIds.length === 0) {
    return;
  }

  const plans = await lockDependentPlans(tx, planIds);
  await markLockedPlanInputsChanged(tx, { planIds: plans.map((plan) => plan.id) });
  const userIds = [...new Set(plans.map((plan) => plan.userId))].toSorted();

  await tx.$queryRaw`
    SELECT id FROM users
    WHERE id = ANY(${userIds}::uuid[])
    ORDER BY id FOR UPDATE
  `;
}

export async function markPlanSourcesChanged(
  tx: LearnerWriteTransaction,
  { planIds }: { planIds: readonly string[] },
): Promise<void> {
  if (planIds.length === 0) {
    return;
  }

  await tx.$executeRaw`
    WITH locked AS (${selectLockedPlans(planIds)})
    UPDATE plans SET source_version = source_version + 1 FROM locked WHERE plans.id = locked.id
  `;
}
