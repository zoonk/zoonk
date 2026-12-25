import "server-only";
import { prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { withPlanRetry } from "./plan-conflict";
import { refreshGoalPath } from "./refresh-goal-path";

export async function refreshTestedOutPlan({ goalId, userId }: { goalId: string; userId: string }) {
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

    await refreshGoalPath({
      goalId,
      keepsOpenUndo: "testOut",
      onConflict: "throw",
      selectUpdate: (loaded) =>
        Promise.resolve(loaded.plan.version === change.plan.version ? {} : null),
    });
  });
}
