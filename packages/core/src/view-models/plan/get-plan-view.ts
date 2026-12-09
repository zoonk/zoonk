import "server-only";
import { type GoalKind } from "@zoonk/db";
import { getGoalPath, getGoalPlan } from "../../plans/get-goal-plan";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { type PlanView } from "../../plans/plan-view-contract";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { isGoalPathSetupLeft, isGoalSetupLeft } from "../onboarding/onboarding-steps";

type PlanTabView<Plan> = {
  goal: { displayName: string; id: string; kind: GoalKind; title: string };
  plan: Plan;
};

export type PlanTabViewResult<Plan = PlanView> =
  | { status: "noGoal" | "notFound" | "preparing" | "unauthorized" }
  | { status: "ready"; view: PlanTabView<Plan> };

type TabInput = { goalId?: string };

async function readPlanTab<Plan>({
  input,
  read,
  setupLeft,
}: {
  input: TabInput;
  read: (
    goalId: string,
  ) => Promise<{ plan: Plan; status: "ready" } | { status: "notFound" | "unauthorized" }>;
  setupLeft: typeof isGoalSetupLeft;
}): Promise<PlanTabViewResult<Plan>> {
  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;

  if (setupLeft(goal)) {
    return { status: "preparing" };
  }

  const result = await read(goal.id);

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

export async function getPlanTabView(input: TabInput = {}): Promise<PlanTabViewResult> {
  "use cache: private";

  return readPlanTab({ input, read: getGoalPlan, setupLeft: isGoalSetupLeft });
}

export async function getPlanTabPathView(
  input: TabInput = {},
): Promise<PlanTabViewResult<PlanPathView>> {
  "use cache: private";

  return readPlanTab({ input, read: getGoalPath, setupLeft: isGoalPathSetupLeft });
}
