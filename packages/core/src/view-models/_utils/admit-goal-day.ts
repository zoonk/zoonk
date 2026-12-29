import { hasStudyGoal } from "../../goals/_utils/study-goal";
import { type OwnedGoal } from "../../learner/_utils/owned-goal";
import { readCurrentGoal } from "../../learner/facts/learning-profile";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { getLearnerSession } from "../../users/get-session";
import { isPlanRevealOwed } from "../onboarding/onboarding-steps";

async function isPlanBuilt({ goalId, userId }: { goalId: string; userId: string }) {
  const plan = await readSavedPlan(userId, goalId);
  return (plan?.items.length ?? 0) > 0;
}

export type GoalDayAdmission =
  | { status: "unauthorized" | "notFound" }
  | { status: "noGoal"; userId: string }
  | { status: "goalNotActive"; userId: string }
  | {
      status: "preparing";
      goal: Pick<
        Extract<OwnedGoal, { status: "ready" }>["goal"],
        "displayName" | "id" | "kind" | "title"
      >;
      userId: string;
    }
  | Exclude<OwnedGoal, { status: "ready" }>
  | { owned: Extract<OwnedGoal, { status: "ready" }>; status: "admitted" };

export function toPreparingGoal({
  displayName,
  id,
  kind,
  title,
  userId,
}: Extract<OwnedGoal, { status: "ready" }>["goal"]): Extract<
  GoalDayAdmission,
  { status: "preparing" }
> {
  return { goal: { displayName, id, kind, title }, status: "preparing", userId };
}

/** Read-only; admits only an owned active goal with a built plan and a seen reveal. */
export async function admitGoalDay(requestedGoalId?: string): Promise<GoalDayAdmission> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const current = requestedGoalId === undefined ? await readCurrentGoal(session) : null;

  if (current?.status === "notFound") {
    return current;
  }

  const goalId = requestedGoalId ?? current?.goal?.id;

  if (!goalId) {
    return { status: "noGoal", userId };
  }

  // Whether the plan is built is read alongside the goal; it's only used once the goal is theirs.
  const [owned, built] = await Promise.all([getOwnedGoal(goalId), isPlanBuilt({ goalId, userId })]);

  if (owned.status !== "ready") {
    return owned;
  }

  if (owned.goal.status !== "active") {
    return { status: "goalNotActive", userId };
  }

  // A quick explanation alone is not a daily study plan.
  if (
    owned.goal.kind === "explain" &&
    !(await hasStudyGoal(userId, session.site?.organizationId))
  ) {
    return { status: "noGoal", userId };
  }

  if (!built || isPlanRevealOwed(owned.goal)) {
    return toPreparingGoal(owned.goal);
  }

  return { owned, status: "admitted" };
}
