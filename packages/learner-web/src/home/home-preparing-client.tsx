"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { HomePreparing } from "@zoonk/learn/home/home-preparing";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { type ComponentProps, useState } from "react";
import { ReadyLessons } from "../components/learn/ready-lessons";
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
  hold,
  readyLessons,
  ...preparing
}: Pick<ComponentProps<typeof HomePreparing>, "banner" | "goalKind"> &
  Pick<FirstLessonRead, "firstLesson" | "goalId" | "hold"> & { readyLessons: ReadyLessonsPage }) {
  const router = useRouter();
  const refresh = () => router.refresh();

  const [read, setRead] = useState<FirstLessonRead>({
    firstLesson,
    generationId: null,
    goalId,
    hold,
  });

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

  const place = { goalId, home: true };

  return (
    <ReadyLessons firstPage={readyLessons} origin={place}>
      <HomePreparing
        {...preparing}
        firstLesson={lesson.firstLesson}
        lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place })}
        lessonLimit={lesson.limit}
        onRefresh={refresh}
        run={lesson.run ?? generation}
      />
    </ReadyLessons>
  );
}
