"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { TodayPreparing } from "@zoonk/learn/today/today-preparing";
import { ReadyLessons } from "@zoonk/learner-web/components/learn/ready-lessons";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { readGoalGenerationId } from "@zoonk/learner-web/lib/goals/read-goal-generation-id";
import { getGoalLessonHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { readFirstLessonAction } from "@zoonk/learner-web/onboarding/first-lesson-action";
import { retryGenerationAction } from "@zoonk/learner-web/onboarding/onboarding-actions";
import { type ComponentProps, useState } from "react";

/**
 * "Try again" starts the run only on the learner's tap. Its own module, so the wait's code loads only
 * for a goal being prepared.
 */
export function TodayPreparingClient({
  firstLesson,
  goalId,
  readyLessons,
  ...preparing
}: Pick<ComponentProps<typeof TodayPreparing>, "banner" | "goalKind"> & {
  firstLesson: FirstLessonRead["firstLesson"];
  goalId: string;
  readyLessons: ReadyLessonsPage;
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

  const place = { goalId, today: true };

  return (
    <ReadyLessons firstPage={readyLessons} origin={place}>
      <TodayPreparing
        {...preparing}
        firstLesson={lesson.firstLesson}
        lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place })}
        onRefresh={refresh}
        run={lesson.run ?? generation}
      />
    </ReadyLessons>
  );
}
