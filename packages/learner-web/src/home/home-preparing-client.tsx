"use client";

import { HomePreparing } from "@zoonk/learn/home/home-preparing";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { type ComponentProps, useState } from "react";
import { useRouter } from "../i18n/navigation";
import { getGoalSetupHref } from "../lib/goals/goal-start-hrefs";
import { readGoalGenerationId } from "../lib/goals/read-goal-generation-id";
import { getGoalLessonHref } from "../lib/lessons/lesson-origin";
import { useWorkflowRun } from "../lib/workflow/use-workflow-run";
import { readFirstLessonAction } from "../onboarding/first-lesson-action";
import { retryGenerationAction } from "../onboarding/onboarding-actions";

/**
 * "Try again" starts the run only on the learner's tap. Its own module, so the wait's code loads only
 * for a goal being prepared.
 */
export function HomePreparingClient({
  firstLesson,
  goalId,
  ...preparing
}: Pick<ComponentProps<typeof HomePreparing>, "banner" | "goalKind"> & {
  firstLesson: FirstLessonRead["firstLesson"];
  goalId: string;
}) {
  const router = useRouter();
  const refresh = () => router.refresh();
  const [read, setRead] = useState<FirstLessonRead>({ firstLesson, generationId: null, goalId });

  const generation = useWorkflowRun({
    generationId: null,
    kind: "firstLesson",
    onReady: refresh,
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  const lesson = useFirstLesson({
    generation,
    onRead: setRead,
    onRequired: () => router.push(getGoalSetupHref(goalId)),
    read,
    readFirstLesson: readFirstLessonAction,
  });

  return (
    <HomePreparing
      {...preparing}
      firstLesson={lesson.firstLesson}
      lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place: { goalId, home: true } })}
      onRefresh={refresh}
      run={lesson.run ?? generation}
    />
  );
}
