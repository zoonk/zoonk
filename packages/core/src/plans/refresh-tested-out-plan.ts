import "server-only";
import { db, desc } from "@zoonk/db";
import { isPlanReady } from "./_utils/apply-plan-change";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanAtToken } from "./_utils/plan-token";
import { withPlanRetry } from "./plan-conflict";
import { refreshGoalPath } from "./refresh-goal-path";

export async function refreshTestedOutPlan({ goalId, userId }: { goalId: string; userId: string }) {
  await withPlanRetry(async () => {
    const change = await db.query.planChanges.findFirst({
      columns: { payload: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { kind: "testedOut", plan: { goal: { userId }, goalId }, status: "applied" },
      with: { plan: { columns: { version: true } } },
    });

    const payload = parsePlanChangePayload(change?.payload);

    if (
      !change ||
      !payload.testReceipt ||
      payload.testOutRescheduled ||
      payload.replannedSince ||
      payload.versionAfter !== change.plan.version
    ) {
      return;
    }

    const context = await loadPlanAtToken(goalId);

    if (!context || context.plan.version !== change.plan.version || !isPlanReady(context)) {
      return;
    }

    await refreshGoalPath({
      goalId,
      keepsOpenUndo: "testOut",
      onConflict: "throw",
      selectUpdate: (loaded) =>
        Promise.resolve(loaded.plan.version === context.plan.version ? {} : null),
    });
  });
}
