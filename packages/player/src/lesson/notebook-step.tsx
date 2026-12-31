"use client";

import { type ComponentProps } from "react";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { LessonPracticeStep } from "./lesson-practice-step";
import { LessonStepView } from "./steps/lesson-step-view";
import { preloadActivityCanvas } from "./use-preload-activity-canvases";

export function preloadNotebookStep({ step }: { step: PlayableLibraryStep }) {
  preloadActivityCanvas(step);
}

/** A mistake can come from any screen a lesson has, so the notebook draws them all. */
export function NotebookStep(props: Omit<ComponentProps<typeof LessonPracticeStep>, "StepView">) {
  return <LessonPracticeStep {...props} StepView={LessonStepView} />;
}
