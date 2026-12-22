import "server-only";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { type getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { isPlanRevealOwed } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { type getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { cacheTag } from "next/cache";
import { JourneyBuildingClient, JourneySetupClient } from "./journey-client";
import { PlanNoGoal } from "./plan-no-goal";

export function getGoalStatus(goal: { status: string } | null) {
  return goal?.status === "paused" || goal?.status === "completed" ? goal.status : "active";
}

/** Kept with the page's prefetch, so the tab opens on the right screen; goal and profile writes expire it. */
async function loadPlanlessStage(
  goalId: string,
): Promise<"building" | "setup" | "test" | "result" | null> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  cacheTag(getGoalsCacheTag(session.user.id), getLearningProfileCacheTag(session.user.id));

  const onboarding = await getPathOnboarding({ goalId });

  if (
    onboarding.status === "ready" &&
    onboarding.onboarding.steps[0] === "placement" &&
    onboarding.onboarding.placement?.mode === "resume"
  ) {
    return onboarding.onboarding.placement.resultReady ? "result" : "test";
  }

  // A goal in setup leads back to setup, where its wait lives, never to its build's own wait.
  return onboarding.status === "ready" && !onboarding.onboarding.planRevealed
    ? "setup"
    : "building";
}

export async function JourneyWithoutPlan({
  goal,
}: {
  goal: { displayName: string; id: string; status: string };
}) {
  const stage = await loadPlanlessStage(goal.id);

  if (!stage) {
    return <PlanNoGoal />;
  }

  const props = {
    goalId: goal.id,
    goalStatus: getGoalStatus(goal),
    goalTitle: goal.displayName,
  } as const;

  return stage === "building" ? (
    <JourneyBuildingClient {...props} key={goal.id} />
  ) : (
    <JourneySetupClient {...props} key={goal.id} stage={stage} />
  );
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
