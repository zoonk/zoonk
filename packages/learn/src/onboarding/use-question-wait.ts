"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useState } from "react";
import { useHistoryView } from "../_utils/use-history-view";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { useSampleLessons } from "../sample-lessons/sample-lessons";
import { type FlowState } from "./_utils/answered-step";
import { type OnboardingRoutes } from "./onboarding-actions";
import { type QuestionWait } from "./question-wait";
import { getSetupWait } from "./steps/setup-wait";
import { getRunStop } from "./steps/wait-run";

/**
 * Lesson 1 behind the questions. A learner who passed a ready lesson 1 to tailor the plan first has
 * chosen already, so their questions don't offer it again.
 */
export function useQuestionWait({
  firstLesson,
  generation,
  routes,
  state: { view },
  tailor,
}: {
  firstLesson: GenerationFirstLesson | null;
  generation: GenerationRun | null;
  routes: OnboardingRoutes;
  state: FlowState;
  tailor: boolean;
}) {
  const [answersFirst, setAnswersFirst] = useState(false);
  const lessons = useHistoryView();
  const openedReady = useFirstValue(firstLesson?.status === "ready");
  const hasLessons = useSampleLessons().length > 0;

  const wait = getSetupWait({
    firstLesson,
    plan: view.planReadiness,
    stop: getRunStop(generation),
    tailor: false,
  });

  const shown =
    wait.kind === "stopped" ||
    ((wait.kind === "lesson" || wait.kind === "lessonReady") && !(tailor && openedReady));

  const value: QuestionWait | null = shown
    ? {
        answersFirst,
        goalKind: view.goal.kind,
        lessonHref: routes.lesson,
        onAnswerFirst: () => setAnswersFirst(true),
        onTry: lessons.show,
        run: generation,
        tailor,
        wait,
      }
    : null;

  return { hideLessons: lessons.hide, picksLesson: lessons.shown && hasLessons, value };
}
