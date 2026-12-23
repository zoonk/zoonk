"use client";

import { LazyGoalReveal } from "@/app/[lang]/(app)/(learn)/_components/lazy-goal-reveal";
import { retryGenerationAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { useRouter } from "@/i18n/navigation";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import {
  JourneyBuilding,
  JourneySetup,
  PlanlessHeader,
} from "@zoonk/learn/journey/journey-planless";
import { type GoalStatusControl } from "@zoonk/learn/journey/journey-screen";
import { useGoalStatus } from "./use-goal-status";

type PlanlessGoal = { goalId: string; goalStatus: GoalStatusControl["status"]; goalTitle: string };

export function JourneySetupClient({
  goalId,
  goalStatus,
  goalTitle,
  stage,
}: PlanlessGoal & { stage: "setup" | "test" | "result" }) {
  const status = useGoalStatus({ goalId, status: goalStatus });

  return (
    <JourneySetup
      stage={stage}
      continueHref={`/start/${goalId}`}
      goalStatus={status}
      goalTitle={goalTitle}
    />
  );
}

export function JourneyRevealClient({
  goalId,
  goalStatus,
  goalTitle,
  reveal,
}: PlanlessGoal & {
  reveal: Omit<React.ComponentProps<typeof LazyGoalReveal>, "header" | "titled" | "toToday">;
}) {
  const router = useRouter();
  const status = useGoalStatus({ goalId, status: goalStatus });

  return (
    <LazyGoalReveal
      {...reveal}
      header={<PlanlessHeader goalStatus={status} goalTitle={goalTitle} />}
      titled
      toToday={() => router.push("/today")}
    />
  );
}

/** "Try again" starts the run only on the learner's tap. */
export function JourneyBuildingClient({ goalId, goalStatus, goalTitle }: PlanlessGoal) {
  const router = useRouter();
  const status = useGoalStatus({ goalId, status: goalStatus });

  const run = useWorkflowRun({
    generationId: null,
    kind: "curriculum",
    onReady: () => router.refresh(),
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <JourneyBuilding
      goalStatus={status}
      goalTitle={goalTitle}
      onRefresh={() => router.refresh()}
      run={run}
    />
  );
}
