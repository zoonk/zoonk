import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { isPlanReady } from "./_utils/apply-plan-change";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanAtToken } from "./_utils/plan-token";
import { withPlanRetry } from "./plan-conflict";
import { refreshGoalPath } from "./refresh-goal-path";

export async function refreshTestedOutPlan({ goalId, userId }: { goalId: string; userId: string }) {
  await withPlanRetry(async () => {
    const change = await prisma.orm.public.PlanChange.where((row) =>
      and(
        row.kind.eq("testedOut"),
        row.plan.some((entry) =>
          and(
            entry.goal.some((goal) => goal.userId.eq(userId)),
            entry.goalId.eq(goalId),
          ),
        ),
        row.status.eq("applied"),
      ),
    )
      .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
      .select("payload")
      .include("plan", (plan) => plan.select("version"))
      .first();

    const payload = parsePlanChangePayload(change?.payload);

    if (
      !change ||
      !payload.testReceipt ||
      payload.testOutRescheduled ||
      payload.replannedSince ||
      payload.versionAfter !== related(change.plan).version
    ) {
      return;
    }

    const context = await loadPlanAtToken(goalId);

    if (
      !context ||
      context.plan.version !== related(change.plan).version ||
      !isPlanReady(context)
    ) {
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
