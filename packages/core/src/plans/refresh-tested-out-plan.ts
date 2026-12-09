import "server-only";
import { prisma } from "@zoonk/db";
import { isPlanReady } from "./_utils/apply-plan-change";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanAtToken } from "./_utils/plan-token";
import { withPlanRetry } from "./plan-conflict";
import { type OnPathLessonStates, refreshGoalPath } from "./refresh-goal-path";

export async function refreshTestedOutPlan({
  goalId,
  onLessonStates,
  userId,
}: {
  goalId: string;
  onLessonStates?: OnPathLessonStates;
  userId: string;
}) {
  await withPlanRetry(async () => {
    const change = await prisma.planChange.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { payload: true, plan: { select: { version: true } } },
      where: { kind: "testedOut", plan: { goal: { userId }, goalId }, status: "applied" },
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
      onLessonStates,
      selectUpdate: (loaded) =>
        Promise.resolve(loaded.plan.version === context.plan.version ? {} : null),
    });
  });
}
