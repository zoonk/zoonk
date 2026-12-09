import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isPlanReady } from "./_utils/apply-plan-change";
import { loadPlanAtToken } from "./_utils/plan-token";
import { commitPath } from "./path/commit-path";
import { computePath, hasSavedPath } from "./path/compute-path";
import { unlessPlanConflict, withPlanRetry } from "./plan-conflict";

export type PathRefreshResult = {
  status: "notFound" | "notReady" | "paused" | "refreshed" | "unchanged";
};

export async function refreshGoalPath({
  extraWrites,
  goalId,
  keepsOpenUndo,
  onConflict = "retry",
}: {
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  goalId: string;
  keepsOpenUndo?: boolean | "testOut";
  onConflict?: "retry" | "throw" | "yield";
}): Promise<PathRefreshResult> {
  const refresh = async (): Promise<PathRefreshResult> => {
    const context = await loadPlanAtToken(goalId);

    if (!context) {
      return { status: "notFound" };
    }

    if (context.goal.status !== "active") {
      return { status: "paused" };
    }

    if (!isPlanReady(context)) {
      return { status: "notReady" };
    }

    const computed = await computePath({ context });

    if (computed.inputsKey === context.plan.inputsKey) {
      return { status: "unchanged" };
    }

    await commitPath({
      computed,
      context,
      extraWrites,
      keepsOpenUndo: keepsOpenUndo ?? !hasSavedPath(context.plan.inputsKey),
    });

    return { status: "refreshed" };
  };

  if (onConflict === "yield") {
    return (await unlessPlanConflict(() => withPlanRetry(refresh))) ?? { status: "unchanged" };
  }

  return onConflict === "retry" ? withPlanRetry(refresh) : refresh();
}
