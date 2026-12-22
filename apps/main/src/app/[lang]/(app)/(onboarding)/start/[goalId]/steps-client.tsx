"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type InitialTest, type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { StepsFlow } from "@zoonk/learn/onboarding/steps-flow";
import { ReadyLessons } from "@zoonk/learner-web/components/learn/ready-lessons";
import { TAILOR_PARAM } from "@zoonk/learner-web/lib/goals/goal-opens-href";
import { readGoalGenerationId } from "@zoonk/learner-web/lib/goals/read-goal-generation-id";
import { RebuildFollower } from "@zoonk/learner-web/lib/goals/rebuild-follower";
import { readLearnerSummaryAgain } from "@zoonk/learner-web/lib/learner/learner-store";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { useOpenStop } from "@zoonk/learner-web/lib/session/use-stop-taps";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { WorkflowRunFollower } from "@zoonk/learner-web/lib/workflow/workflow-run-follower";
import { retryGenerationAction } from "@zoonk/learner-web/onboarding/onboarding-actions";
import { REVIEW_PARAM } from "@zoonk/learner-web/onboarding/start-params";
import { useOnboardingNavigation } from "@zoonk/learner-web/onboarding/use-onboarding-navigation";
import { useSyncExternalStore } from "react";
import { WEB_ONBOARDING_ACTIONS, useWebOnboardingRoutes } from "../onboarding-client-actions";

function subscribeToHistory(change: () => void) {
  globalThis.addEventListener("popstate", change);
  return () => globalThis.removeEventListener("popstate", change);
}

function previousGoal() {
  const { navigation } = globalThis as Partial<Pick<Window, "navigation">>;
  const index = navigation?.currentEntry?.index ?? 0;
  const entry = navigation?.entries()[index - 1]?.url;

  if (!entry) {
    return null;
  }

  const url = new URL(entry);

  const isPlan =
    url.pathname === location.pathname &&
    new URLSearchParams(location.search).has(TAILOR_PARAM) &&
    !url.searchParams.has(TAILOR_PARAM);

  return isPlan
    ? url.pathname.split("/").at(-1)
    : url.searchParams.get(REVIEW_PARAM)?.split(",")[0];
}

export function StepsClient({
  initialPlan,
  initialTest,
  onboarding,
  overview,
  questionsLeft,
  readyLessons,
  tailor,
  userId,
}: {
  initialPlan: RevealedPlan | null;
  initialTest: InitialTest | null;
  onboarding: PathOnboardingView;
  overview: boolean;
  questionsLeft: boolean;
  readyLessons: ReadyLessonsPage;
  tailor: boolean;
  userId: string;
}) {
  const navigation = useOnboardingNavigation();
  const openStop = useOpenStop(userId);
  const routes = useWebOnboardingRoutes();
  const goalId = onboarding.goal.id;
  const previous = useSyncExternalStore(subscribeToHistory, previousGoal, () => null);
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
    <ReadyLessons firstPage={readyLessons} origin={{ goalId }}>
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
            previous === goalId && !onboarding.planRevealed
              ? () => globalThis.history.back()
              : undefined
          }
          openStop={openStop}
          overview={overview}
          questionsLeft={questionsLeft}
          routes={routes}
          summaryAudience={summaryGoal?.audience}
          tailor={tailor}
        />
      </GenerationFollowerProvider>
    </ReadyLessons>
  );
}
