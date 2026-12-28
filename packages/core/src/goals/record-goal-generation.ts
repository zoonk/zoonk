import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { type GoalRebuildFollowUp, isGoalRebuildOwed } from "./goal-rebuild-follow-up";

/**
 * Only the workflow that acquired the run token clears an earlier failure: an HTTP receipt can
 * arrive after it failed. A rebuild's run is followed only while its ask is owed, so a run started
 * for an ask that was just done or replaced never takes the goal from the run that has it.
 */
export async function recordGoalGeneration({
  clearFailure = true,
  expectedGenerationId,
  followUp,
  generationId,
  goalId,
}: {
  clearFailure?: boolean;
  /** The value observed before HTTP started the run; a newer workflow record wins. */
  expectedGenerationId?: string | null;
  followUp?: GoalRebuildFollowUp;
  generationId: string;
  goalId: string;
}): Promise<void> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { plan: { columns: { id: true } } },
  });

  if (!goal) {
    return;
  }

  await writeLearnerChange(
    { lockPlanIds: goal.plan ? [goal.plan.id] : [], userId: goal.userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({ where: { id: goalId } });

      const plan = goal.plan
        ? await tx.query.plans.findFirst({ where: { id: goal.plan.id } })
        : null;

      if (
        !current ||
        (expectedGenerationId !== undefined &&
          current.generationRunId !== expectedGenerationId &&
          current.generationRunId !== generationId) ||
        (current.generationRunId === generationId && (!clearFailure || !plan?.buildFailedAt)) ||
        (followUp && !(await isGoalRebuildOwed({ db: tx, followUp, goalId })))
      ) {
        return unchanged(null);
      }

      await tx
        .update(tables.goals)
        .set({ generationRunId: generationId })
        .where(eq(tables.goals.id, goalId));

      if (plan && clearFailure) {
        await tx
          .update(tables.plans)
          .set({ buildFailedAt: null })
          .where(matching.plans({ buildFailedAt: { isNotNull: true }, id: plan.id }));
      }
    },
  );
}

/**
 * Once the learner has seen the plan, a failed run leaves it as it is. A goal continued at its next
 * level starts revealed with no plan yet, so its build can still give up.
 */
export async function recordGoalBuildFailure({
  goalId,
  generationId,
}: {
  goalId: string;
  generationId: string;
}): Promise<void> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { plan: { columns: { id: true } } },
  });

  if (!goal?.plan) {
    return;
  }

  const planId = goal.plan.id;

  await writeLearnerChange({ lockPlanIds: [planId], userId: goal.userId }, async (tx) => {
    const plan = await tx.query.plans.findFirst({
      columns: { graph: true },
      where: { id: planId },
    });

    const isBuilt = parsePlanGraph(plan?.graph).skills.length > 0;

    const updated = await tx
      .update(tables.plans)
      .set({ buildFailedAt: new Date() })
      .where(
        matching.plans({
          buildFailedAt: { isNull: true },
          goal: {
            generationRunId: generationId,
            ...(isBuilt && { planRevealedAt: { isNull: true } }),
          },
          id: planId,
        }),
      );

    if ((updated.rowCount ?? 0) === 0) {
      return unchanged(null);
    }
  });
}
