import "server-only";
import { prisma } from "@zoonk/db";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanGraph } from "./path/plan-state";

/** The start saved the public graph with the goal. Only its first layout is still owed. */
export async function finishLinkedPlan(goalId: string) {
  const plan = await prisma.plan.findFirst({
    select: { goal: { select: { audience: true } }, graph: true },
    where: { goal: { sourcePlanId: { not: null } }, goalId, inputsKey: null },
  });

  if (plan) {
    await createGoalPath({
      fromPlanLink: { audience: plan.goal.audience },
      goalId,
      graph: parsePlanGraph(plan.graph),
    });
  }
}
