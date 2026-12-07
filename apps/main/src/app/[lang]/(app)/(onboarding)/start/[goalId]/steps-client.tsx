"use client";

import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { findGoalTimeToCover } from "@/lib/goals/goal-time-advice";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { RebuildFollower } from "@/lib/goals/rebuild-follower";
import { readLearnerSummaryAgain } from "@/lib/learner/learner-store";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { WebDayStepOpenerProvider } from "@/lib/session/day-step-opener";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import {
  type RevealPlanActions,
  type RevealedPlan,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { StepsFlow } from "@zoonk/learn/onboarding/steps-flow";
import { PageDeckProvider } from "@zoonk/learn/wait/wait-deck";
import { retryGenerationAction } from "../onboarding-actions";
import { WEB_ONBOARDING_ACTIONS, useWebOnboardingRoutes } from "../onboarding-client-actions";
import { useOnboardingNavigation } from "../use-onboarding-navigation";

async function rereadSummaryAfter(write: Promise<boolean>): Promise<boolean> {
  const saved = await write;

  if (saved) {
    readLearnerSummaryAgain();
  }

  return saved;
}

export function StepsClient(props: {
  deck: WarmUpDeck | null;
  initialPlan: RevealedPlan | null;
  isGuest: boolean;
  onboarding: OnboardingView;
  planActions: Omit<RevealPlanActions, "adviseOnBases" | "findTimeToCover">;
  userId: string;
}) {
  const navigation = useOnboardingNavigation();
  const routes = useWebOnboardingRoutes();
  const goalId = props.onboarding.goal.id;
  // Unknown until the learner's summary reads; the reveal draws no buddy until then.
  const learner = useLearnerSummary();

  const audience =
    learner.status === "ready"
      ? learner.summary.goals.find((goal) => goal.id === goalId)?.audience
      : undefined;

  const audienceActions = props.planActions.audience;

  const generation = useWorkflowRun({
    generationId: props.onboarding.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <PageDeckProvider deck={props.deck}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        <WebDayStepOpenerProvider userId={props.userId}>
          {audience?.rebuild === "preparing" && (
            <RebuildFollower goalId={goalId} onSettled={readLearnerSummaryAgain} />
          )}
          <StepsFlow
            {...props}
            actions={WEB_ONBOARDING_ACTIONS}
            buddy={learner.status === "ready" ? learner.summary.buddy : undefined}
            planActions={{
              ...props.planActions,
              adviseOnBases: () => getGoalBasesAdvice(goalId),
              audience: audienceActions && {
                onChange: (picked) => rereadSummaryAfter(audienceActions.onChange(picked)),
                onRetry: () => rereadSummaryAfter(audienceActions.onRetry()),
              },
              // The API saves the choice, so unlike the other changes nothing drops the pages kept.
              chooseTools: async (input) => {
                const chosen = await props.planActions.chooseTools(input);

                if (chosen === true) {
                  navigation.refreshPages();
                }

                return chosen;
              },
              findTimeToCover: () => findGoalTimeToCover({ goalId }),
            }}
            generation={generation}
            navigation={navigation}
            routes={routes}
            summaryAudience={audience}
          />
        </WebDayStepOpenerProvider>
      </GenerationFollowerProvider>
    </PageDeckProvider>
  );
}
