"use client";

import { retryGenerationAction } from "@/app/[lang]/(instant)/(app)/(onboarding)/start/onboarding-actions";
import { useRouter } from "@/i18n/navigation";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { TodayPreparing } from "@zoonk/learn/today/today-preparing";

/**
 * "Try again" starts the run only on the learner's tap. Its own module, so the wait's code loads only
 * for a goal being prepared.
 */
export function TodayPreparingClient({
  banner,
  goalId,
  goalTitle,
}: {
  banner: React.ReactNode;
  goalId: string;
  goalTitle: string;
}) {
  const router = useRouter();

  const run = useWorkflowRun({
    generationId: null,
    kind: "firstLesson",
    onReady: () => router.refresh(),
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <TodayPreparing
      banner={banner}
      goalTitle={goalTitle}
      onRefresh={() => router.refresh()}
      run={run}
    />
  );
}
