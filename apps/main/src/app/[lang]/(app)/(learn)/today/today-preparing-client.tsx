"use client";

import { retryGenerationAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { TryLessons } from "@/components/learn/try-lessons";
import { useRouter } from "@/i18n/navigation";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { TodayPreparing } from "@zoonk/learn/today/today-preparing";
import { type ComponentProps } from "react";

/**
 * "Try again" starts the run only on the learner's tap. Its own module, so the wait's code loads only
 * for a goal being prepared.
 */
export function TodayPreparingClient({
  goalId,
  sampleLessons,
  ...preparing
}: Pick<ComponentProps<typeof TodayPreparing>, "banner" | "firstLesson" | "goalKind"> & {
  goalId: string;
  sampleLessons: SampleLesson[];
}) {
  const router = useRouter();
  const refresh = () => router.refresh();

  const run = useWorkflowRun({
    generationId: null,
    kind: "firstLesson",
    onReady: refresh,
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <TryLessons lessons={sampleLessons} origin={{ goalId }}>
      <TodayPreparing
        {...preparing}
        lessonHref={(lessonId) => `/learn/${lessonId}`}
        onRefresh={refresh}
        run={run}
      />
    </TryLessons>
  );
}
