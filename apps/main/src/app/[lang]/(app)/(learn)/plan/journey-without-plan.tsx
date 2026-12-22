import "server-only";
import { type getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { isPlanRevealOwed } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { type getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { loadGoalSetup } from "../_components/load-goal-setup";
import {
  JourneyBuildingClient,
  JourneyRevealClient,
  JourneySetupClient,
} from "./journey-planless-client";
import { PlanNoGoal } from "./plan-no-goal";

export function getGoalStatus(goal: { status: string } | null) {
  return goal?.status === "paused" || goal?.status === "completed" ? goal.status : "active";
}

export async function JourneyWithoutPlan({
  goal,
}: {
  goal: { displayName: string; id: string; status: string };
}) {
  const setup = await loadGoalSetup(goal.id);

  if (!setup) {
    return <PlanNoGoal />;
  }

  const props = {
    goalId: goal.id,
    goalStatus: getGoalStatus(goal),
    goalTitle: goal.displayName,
  } as const;

  const { plan, planRevealed, required, test } = setup;

  if (test) {
    return (
      <JourneySetupClient {...props} key={goal.id} stage={test.resultReady ? "result" : "test"} />
    );
  }

  if (planRevealed) {
    return <JourneyBuildingClient {...props} key={goal.id} />;
  }

  // Today shows the same reveal: a ready plan is one press away from either tab.
  if (plan && !required && props.goalStatus === "active") {
    return (
      <JourneyRevealClient
        {...props}
        key={goal.id}
        reveal={{
          goal: { displayName: setup.goal.displayName, id: setup.goal.id, kind: setup.goal.kind },
          guide: setup.guide,
          initialPlan: plan,
          questionsLeft: setup.questionsLeft,
          readyLessons: setup.readyLessons,
          userId: setup.userId,
        }}
      />
    );
  }

  // A goal in setup leads back to setup, where its wait lives, never to its build's own wait.
  return <JourneySetupClient {...props} key={goal.id} stage="setup" />;
}

export /** As on the apps, setup comes first: a plan built while setup is unfinished waits for its reveal. */
function getShownPlan({
  owned,
  result,
}: {
  owned: Awaited<ReturnType<typeof getOwnedGoal>> | null;
  result: Awaited<ReturnType<typeof getPlanTabPathView>>;
}) {
  if (result.status !== "ready" || !result.view.plan.ready) {
    return null;
  }

  return owned?.status === "ready" && isPlanRevealOwed(owned.goal) ? null : result.view;
}
