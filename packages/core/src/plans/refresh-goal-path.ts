import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isPlanReady } from "./_utils/apply-plan-change";
import { type PlanContext } from "./_utils/plan-context";
import { loadPlanAtToken } from "./_utils/plan-token";
import { type PlanChangeRecord } from "./_utils/replan";
import { commitPath } from "./path/commit-path";
import { type ComputedPath, computePath, hasSavedPath } from "./path/compute-path";
import { type OnPathLessonStates } from "./path/open-lesson-states";
import { unlessPlanConflict, withPlanRetry } from "./plan-conflict";

export { type OnPathLessonStates } from "./path/open-lesson-states";

type PathUpdate = {
  /** A change that counts what the new path adds is worded from the path once it's computed. */
  change?: PlanChangeRecord | ((effect: ComputedPath["effect"]) => PlanChangeRecord);
  items?: PlanContext["items"];
  relearnSkillIds?: ReadonlySet<string>;
  state?: PlanContext["state"];
};

export type PathRefreshResult = {
  status: "notFound" | "notReady" | "paused" | "refreshed" | "unchanged";
};

export async function refreshGoalPath({
  extraWrites,
  goalId,
  keepsOpenUndo,
  now,
  onConflict = "retry",
  onLessonStates,
  selectUpdate,
}: {
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  goalId: string;
  keepsOpenUndo?: boolean | "testOut";
  now?: Date;
  onConflict?: "retry" | "throw" | "yield";
  onLessonStates?: OnPathLessonStates;
  selectUpdate?: (context: PlanContext) => Promise<PathUpdate | null>;
}): Promise<PathRefreshResult> {
  const refresh = async (): Promise<PathRefreshResult> => {
    const context = await loadPlanAtToken(goalId, { now });

    if (!context) {
      return { status: "notFound" };
    }

    if (context.goal.status !== "active") {
      return { status: "paused" };
    }

    const hasExplanation =
      context.goal.kind === "explain" && context.items.some((item) => item.lessonId);

    if (!isPlanReady(context) && !hasExplanation) {
      return { status: "notReady" };
    }

    const update = selectUpdate ? await selectUpdate(context) : {};

    if (!update) {
      return { status: "unchanged" };
    }

    const computed = await computePath({
      context: update.items ? { ...context, items: update.items } : context,
      now,
      relearnSkillIds: update.relearnSkillIds,
      state: update.state,
    });

    if (computed.inputsKey === context.plan.inputsKey) {
      return { status: "unchanged" };
    }

    await commitPath({
      change: typeof update.change === "function" ? update.change(computed.effect) : update.change,
      computed,
      context,
      extraWrites,
      keepsOpenUndo:
        keepsOpenUndo ?? (!hasSavedPath(context.plan.inputsKey) || (!selectUpdate && "testOut")),
      onLessonStates,
    });

    return { status: "refreshed" };
  };

  if (onConflict === "yield") {
    return (await unlessPlanConflict(() => withPlanRetry(refresh))) ?? { status: "unchanged" };
  }

  return onConflict === "retry" ? withPlanRetry(refresh) : refresh();
}
