import { type TransactionClient, sql } from "./index";

export type LearnerWriteTransaction = TransactionClient;

export async function markLockedPlanInputsChanged(
  tx: TransactionClient,
  { planIds }: { planIds: readonly string[] },
): Promise<void> {
  await tx.execute(sql`
    UPDATE plans SET input_version = input_version + 1
    WHERE id = ANY(${sql.param([...planIds])}::uuid[])
  `);
}

/**
 * Learner writers lock plans, then learner rows, then their own rows, so two of them wait for each
 * other instead of deadlocking.
 */
export async function lockLearnerPlans(
  tx: TransactionClient,
  { goalIds, userIds }: { goalIds?: readonly string[]; userIds: readonly string[] },
): Promise<string[]> {
  const plans = (
    await tx.execute<{ id: string }>(sql`
    SELECT plan.id FROM plans AS plan
    JOIN goals AS goal ON goal.id = plan.goal_id
    WHERE goal.user_id = ANY(${sql.param([...userIds])}::uuid[])
      AND (${goalIds === undefined} OR goal.id = ANY(${sql.param([...(goalIds ?? [])])}::uuid[]))
    ORDER BY plan.id FOR UPDATE OF plan
  `)
  ).rows;

  return plans.map((plan) => plan.id);
}

export async function markPlanInputsChanged(
  tx: TransactionClient,
  { goalIds, userIds }: { goalIds?: readonly string[]; userIds: readonly string[] },
): Promise<string[]> {
  const planIds = await lockLearnerPlans(tx, { goalIds, userIds });
  await markLockedPlanInputsChanged(tx, { planIds });
  return planIds;
}

/** Plans lock before learners (see `lockLearnerPlans`), so a writer passes the plans it updates. */
export async function lockLearner(
  tx: TransactionClient,
  { lockPlanIds = [], userId }: { lockPlanIds?: readonly string[]; userId: string },
): Promise<void> {
  if (lockPlanIds.length > 0) {
    await tx.execute(sql`
      SELECT plan.id FROM plans AS plan
      JOIN goals AS goal ON goal.id = plan.goal_id
      WHERE plan.id = ANY(${sql.param([...lockPlanIds])}::uuid[]) AND goal.user_id = ${userId}::uuid
      ORDER BY plan.id FOR UPDATE OF plan
    `);
  }

  const [user] = (
    await tx.execute<{ id: string }>(sql`
    SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE
  `)
  ).rows;

  if (!user) {
    throw new Error("Cannot lock a missing learner");
  }
}
