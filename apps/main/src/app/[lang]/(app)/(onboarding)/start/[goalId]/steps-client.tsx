"use client";

import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { RebuildFollower } from "@/lib/goals/rebuild-follower";
import { readLearnerSummaryAgain } from "@/lib/learner/learner-store";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { useOpenStop } from "@/lib/session/use-stop-taps";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type InitialTest, type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { StepsFlow } from "@zoonk/learn/onboarding/steps-flow";
import { PageDeckProvider } from "@zoonk/learn/wait/wait-deck";
import { useSyncExternalStore } from "react";
import { retryGenerationAction } from "../onboarding-actions";
import { WEB_ONBOARDING_ACTIONS, useWebOnboardingRoutes } from "../onboarding-client-actions";
import { REVIEW_PARAM } from "../start-params";
import { useOnboardingNavigation } from "../use-onboarding-navigation";

function subscribeToHistory(change: () => void) {
  globalThis.addEventListener("popstate", change);
  return () => globalThis.removeEventListener("popstate", change);
}

function previousCard() {
  const { navigation } = globalThis as Partial<Pick<Window, "navigation">>;
  const index = navigation?.currentEntry?.index ?? 0;
  const url = navigation?.entries()[index - 1]?.url;
  return url ? (new URL(url).searchParams.get(REVIEW_PARAM)?.split(",")[0] ?? null) : null;
}

export function StepsClient({
  deck,
  initialPlan,
  initialTest,
  onboarding,
  userId,
}: {
  deck: WarmUpDeck | null;
  initialPlan: RevealedPlan | null;
  initialTest: InitialTest | null;
  onboarding: PathOnboardingView;
  userId: string;
}) {
  const navigation = useOnboardingNavigation();
  const openStop = useOpenStop(userId);
  const routes = useWebOnboardingRoutes();
  const goalId = onboarding.goal.id;
  const card = useSyncExternalStore(subscribeToHistory, previousCard, () => null);
  // Unknown until the learner's summary reads; a stopped build draws no buddy until then.
  const learner = useLearnerSummary();

  const summaryGoal =
    learner.status === "ready"
      ? learner.summary.goals.find((goal) => goal.id === goalId)
      : undefined;

  const generation = useWorkflowRun({
    generationId: onboarding.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <PageDeckProvider deck={deck}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        {summaryGoal?.rebuild === "preparing" && (
          <RebuildFollower goalId={goalId} onSettled={readLearnerSummaryAgain} />
        )}
        <StepsFlow
          actions={WEB_ONBOARDING_ACTIONS}
          buddy={learner.status === "ready" ? learner.summary.buddy : undefined}
          generation={generation}
          initialPlan={initialPlan}
          initialTest={initialTest}
          navigation={navigation}
          onboarding={onboarding}
          onBackToCard={
            card === goalId && !onboarding.planRevealed
              ? () => globalThis.history.back()
              : undefined
          }
          openStop={openStop}
          routes={routes}
          summaryAudience={summaryGoal?.audience}
        />
      </GenerationFollowerProvider>
    </PageDeckProvider>
  );
}
