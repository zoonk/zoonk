import "server-only";
import { type getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { isPlanRevealOwed } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { type getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { LazyReadyLessons } from "../components/learn/lazy-ready-lessons";
import { loadGoalSetup } from "../frame/load-goal-setup";
import { StagesNoGoal } from "./stages-no-goal";
import { GoalSetupClient, PlanBuildingClient, PlanRevealClient } from "./stages-planless-client";

export function getGoalStatus(goal: { status: string } | null) {
  return goal?.status === "paused" || goal?.status === "completed" ? goal.status : "active";
}

export async function StagesWithoutPlan({
  goal,
}: {
  goal: { displayName: string; id: string; status: string };
}) {
  const setup = await loadGoalSetup(goal.id);

  if (!setup) {
    return <StagesNoGoal />;
  }

  const props = {
    goalId: goal.id,
    goalStatus: getGoalStatus(goal),
    goalTitle: goal.displayName,
  } as const;

  const { plan, planRevealed, required, test } = setup;

  if (test) {
    return (
      <GoalSetupClient {...props} key={goal.id} stage={test.resultReady ? "result" : "test"} />
    );
  }

  if (planRevealed) {
    return <PlanBuildingClient {...props} key={goal.id} />;
  }

  // Learn shows the same reveal: a ready plan is one press away from either page.
  if (plan && !required && props.goalStatus === "active") {
    return (
      <LazyReadyLessons
        lessons={setup.readyLessons}
        key={goal.id}
        origin={{ goalId: goal.id, home: true }}
      >
        <PlanRevealClient
          {...props}
          reveal={{
            exam: setup.exam,
            goal: { displayName: setup.goal.displayName, id: setup.goal.id, kind: setup.goal.kind },
            guide: setup.guide,
            initialPlan: plan,
            questionsLeft: setup.questionsLeft,
            userId: setup.userId,
          }}
        />
      </LazyReadyLessons>
    );
  }

  // A goal in setup leads back to setup, where its wait lives, never to its build's own wait.
  return <GoalSetupClient {...props} key={goal.id} stage="setup" />;
}

/** As on the apps, setup comes first: a plan built while setup is unfinished waits for its reveal. */
export function getShownPlan({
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
