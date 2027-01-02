import "server-only";
import { type GoalKind } from "@zoonk/db";
import { loadGoalPath } from "../../plans/get-goal-plan";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { resolveViewGoal } from "../_utils/resolve-view-goal";

type ViewUnavailable = { status: "noGoal" | "notFound" | "unauthorized" };
type ViewGoal = { displayName: string; id: string; kind: GoalKind; title: string };

type PlanTabViewResult =
  | ViewUnavailable
  | { status: "ready"; view: { goal: ViewGoal; plan: PlanPathView } };

export type FullPlanViewResult =
  | ViewUnavailable
  | {
      status: "ready";
      view: {
        goal: ViewGoal;
        /** The learner's next lessons are being outlined. */
        outliningNext: boolean;
        plan: Omit<PlanPathView, "stages">;
        /** Null for an exam, whose stages can be a thousand and whose subjects' pages list its chapters. */
        stages: PlanPathView["stages"] | null;
      };
    };

async function loadPlanView(goalId?: string): Promise<PlanTabViewResult> {
  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const result = await loadGoalPath(goal.id);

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

export async function getPlanTabPathView(
  input: { goalId?: string } = {},
): Promise<PlanTabViewResult> {
  "use cache: private";

  return loadPlanView(input.goalId);
}

/** The plan as Full plan shows it, beside the stages it reads as rows. */
export async function getFullPlanView(
  input: { goalId?: string } = {},
): Promise<FullPlanViewResult> {
  "use cache: private";

  const result = await loadPlanView(input.goalId);

  if (result.status !== "ready") {
    return result;
  }

  const { goal, plan } = result.view;
  const { stages, ...rest } = plan;

  return {
    status: "ready",
    view: {
      goal,
      outliningNext: stages.some(({ chapters }) =>
        chapters.some(({ state, writing }) => state === "current" && writing),
      ),
      plan: rest,
      stages: goal.kind === "exam" ? null : stages,
    },
  };
}
