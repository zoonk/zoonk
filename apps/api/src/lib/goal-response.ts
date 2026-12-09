import { getGoal } from "@zoonk/core/goals/get-goal";
import { type GoalPathView, type GoalView } from "@zoonk/core/goals/goal-contract";

export function mergeGoalResponse(path: GoalPathView, previous?: GoalView) {
  return { ...previous, ...path, plan: path.plan ? { ...previous?.plan, ...path.plan } : null };
}

export async function readGoalResponse(path: GoalPathView) {
  const previous = await getGoal(path.id);
  return mergeGoalResponse(path, previous.status === "ready" ? previous.goal : undefined);
}
