"use client";

import { TryLessons } from "@/components/learn/try-lessons";
import { TAILOR_PARAM } from "@/lib/goals/goal-opens-href";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { RebuildFollower } from "@/lib/goals/rebuild-follower";
import { readLearnerSummaryAgain } from "@/lib/learner/learner-store";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { useOpenStop } from "@/lib/session/use-stop-taps";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type InitialTest, type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { StepsFlow } from "@zoonk/learn/onboarding/steps-flow";
import { useSyncExternalStore } from "react";
import { retryGenerationAction } from "../onboarding-actions";
import { WEB_ONBOARDING_ACTIONS, useWebOnboardingRoutes } from "../onboarding-client-actions";
import { REVIEW_PARAM } from "../start-params";
import { useOnboardingNavigation } from "../use-onboarding-navigation";

function subscribeToHistory(change: () => void) {
  globalThis.addEventListener("popstate", change);
  return () => globalThis.removeEventListener("popstate", change);
}

/** The goal whose card, or whose plan, the page before this one in the browser's history shows. */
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
  questionsLeft,
  sampleLessons,
  tailor,
  userId,
}: {
  initialPlan: RevealedPlan | null;
  initialTest: InitialTest | null;
  onboarding: PathOnboardingView;
  questionsLeft: boolean;
  sampleLessons: SampleLesson[];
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

  const audience =
    learner.status === "ready"
      ? learner.summary.goals.find((goal) => goal.id === goalId)?.audience
      : undefined;

  const generation = useWorkflowRun({
    generationId: onboarding.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <TryLessons lessons={sampleLessons} origin={{ goalId }}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        {audience?.rebuild === "preparing" && (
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
          questionsLeft={questionsLeft}
          routes={routes}
          summaryAudience={audience}
          tailor={tailor}
        />
      </GenerationFollowerProvider>
    </TryLessons>
  );
}
