import "server-only";
import { and, prisma } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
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
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .include("plan", (plan) => plan.select("id"))
    .first();

  if (!goal) {
    return;
  }

  await writeLearnerChange(
    { lockPlanIds: goal.plan ? [goal.plan.id] : [], userId: goal.userId },
    async (tx) => {
      const current = await tx.orm.public.Goal.where({ id: goalId }).first();
      const plan = goal.plan ? await tx.orm.public.Plan.where({ id: goal.plan.id }).first() : null;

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

      await tx.orm.public.Goal.where({ id: goalId }).updateAndCount({
        generationRunId: generationId,
      });

      if (plan && clearFailure) {
        await tx.orm.public.Plan.where((row) =>
          and(row.buildFailedAt.isNotNull(), row.id.eq(plan.id)),
        ).updateAndCount({ buildFailedAt: null });
      }
    },
  );
}

export async function recordGoalBuildFailure({
  goalId,
  generationId,
}: {
  goalId: string;
  generationId: string;
}): Promise<void> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .include("plan", (plan) => plan.select("id"))
    .first();

  if (!goal?.plan) {
    return;
  }

  const planId = goal.plan.id;

  await writeLearnerChange({ lockPlanIds: [planId], userId: goal.userId }, async (tx) => {
    const updated = await tx.orm.public.Plan.where((row) =>
      and(
        row.buildFailedAt.isNull(),
        row.goal.some((entry) =>
          and(entry.generationRunId.eq(generationId), entry.planRevealedAt.isNull()),
        ),
        row.id.eq(planId),
      ),
    ).updateAndCount({ buildFailedAt: new Date() });

    if (updated === 0) {
      return unchanged(null);
    }
  });
}
