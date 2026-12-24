"use client";

import { exerciseDraft } from "../lesson/_utils/lesson-place";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { type GuidedStep, getGuidedStep } from "./guide-work";
import { lessonGuide } from "./load-lesson-guide";

/** The step in view, while its guide is what plays it. */
export function useGuidedStep(): GuidedStep | null {
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  return (
    step &&
    getGuidedStep(step, {
      answer: state.answers[step.id],
      draft: exerciseDraft(state, step.id)?.work,
    })
  );
}

export function GuidedLessonScreen({ step }: { step: GuidedStep }) {
  const { LessonGuide } = lessonGuide.useRequiredModule();
  return <LessonGuide step={step} />;
}
