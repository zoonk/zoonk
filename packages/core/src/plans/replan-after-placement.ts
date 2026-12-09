import "server-only";
import { keepOpenSessionSelection } from "../sessions/_utils/skip-tested-out-blocks";
import { isPlanReady } from "./_utils/apply-plan-change";
import { commitPlan } from "./_utils/commit-plan";
import { getCoverageChange } from "./_utils/coverage-change";
import { loadPlanAtToken } from "./_utils/plan-token";
import { isPlanUnchanged } from "./_utils/plan-unchanged";
import { computePlan } from "./_utils/replan";
import { hasSavedPath } from "./path/compute-path";
import { type OnPathLessonStates, refreshGoalPath } from "./refresh-goal-path";

export async function replanAfterPlacement({
  goalId,
  now,
  onLessonStates,
  ordered = false,
  timeZone,
}: {
  goalId: string;
  now: Date;
  onLessonStates?: OnPathLessonStates;
  ordered?: boolean;
  timeZone: string;
}): Promise<void> {
  const context = await loadPlanAtToken(goalId, { now, timeZone });

  if (!context || !isPlanReady(context)) {
    return;
  }

  if (ordered || hasSavedPath(context.plan.inputsKey)) {
    await refreshGoalPath({
      goalId,
      keepsOpenUndo: true,
      now,
      onConflict: "throw",
      onLessonStates,
    });

    return;
  }

  const computed = await computePlan({ context, mode: "forced", now });

  const languageStart = context.goal.kind === "language";

  if (
    computed.inputsKey === context.plan.inputsKey &&
    (!languageStart || isPlanUnchanged({ computed, context }))
  ) {
    return;
  }

  await commitPlan({
    change: getCoverageChange(computed),
    computed,
    context,
    extraWrites: (tx) =>
      keepOpenSessionSelection(tx, { goalId, planVersion: context.plan.version + 1 }),
    keepsOpenUndo: languageStart,
  });
}
