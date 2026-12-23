import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { markLockedPlanInputsChanged } from "@zoonk/db/learner-writes";
import { lockPlans } from "../../../learner/_utils/mark-learner-changed";
import { resolvePlanInputDependents } from "../../../plans/_utils/plan-input-dependencies";

type Merge = { duplicateId: string; survivorId: string };

async function loadPlanIds(tx: TransactionClient, { duplicateId, survivorId }: Merge) {
  const [dependent, mastering] = await Promise.all([
    resolvePlanInputDependents(tx, { skillIds: [duplicateId, survivorId] }),
    tx.plan.findMany({
      select: { id: true },
      where: { goal: { user: { learnerSkills: { some: { skillId: duplicateId } } } } },
    }),
  ]);

  return [...new Set([...dependent, ...mastering.map(({ id }) => id)])];
}

/**
 * Plans lock first, as a learner's own writes do. Then the two skills, their aliases and both ends
 * of the links the merge moves, for a key change, so an answer or a question on either waits.
 */
export async function lockSkillMerge(tx: TransactionClient, merge: Merge): Promise<void> {
  await lockPlans(tx, await loadPlanIds(tx, merge));

  const ids = [merge.duplicateId, merge.survivorId];

  await tx.$queryRaw`
    SELECT id FROM skills
    WHERE id = ANY(${ids}::uuid[]) OR merged_into_id = ANY(${ids}::uuid[])
      OR id IN (SELECT prerequisite_id FROM skill_prerequisites WHERE skill_id = ANY(${ids}::uuid[]))
      OR id IN (SELECT skill_id FROM skill_prerequisites WHERE prerequisite_id = ANY(${ids}::uuid[]))
    ORDER BY id FOR UPDATE
  `;

  // Read again: another merge could have brought more plans while this one waited.
  await markLockedPlanInputsChanged(tx, { planIds: await loadPlanIds(tx, merge) });
}
