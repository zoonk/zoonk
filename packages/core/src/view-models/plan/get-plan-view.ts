import "server-only";
import { type GoalKind } from "@zoonk/db";
import { getGoalPath } from "../../plans/get-goal-plan";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { resolveViewGoal } from "../_utils/resolve-view-goal";

type PlanTabViewResult =
  | { status: "noGoal" | "notFound" | "unauthorized" }
  | {
      status: "ready";
      view: {
        goal: { displayName: string; id: string; kind: GoalKind; title: string };
        plan: PlanPathView;
      };
    };

export async function getPlanTabPathView(
  input: { goalId?: string } = {},
): Promise<PlanTabViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const result = await getGoalPath(goal.id);

  if (result.status !== "ready") {
    return result;
  }

  return {
    status: "ready",
    view: {
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      plan: result.plan,
    },
  };
}
