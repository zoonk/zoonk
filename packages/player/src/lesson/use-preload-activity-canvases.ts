"use client";

import { useEffect } from "react";
import { activityRenderers } from "../activities/activity-registry";
import { lessonGuide } from "../guide/load-lesson-guide";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { practiceView } from "./steps/activity-step-view";

function canvasTemplate(step: PlayableLibraryStep) {
  if (step.kind === "activity") {
    return step.content.template;
  }

  if (step.kind === "explanation") {
    return step.content.explore?.template;
  }

  return null;
}

export function preloadActivityCanvas(step: PlayableLibraryStep) {
  const template = canvasTemplate(step);

  if (!template) {
    return;
  }

  const renderer = activityRenderers[template];
  void renderer.load();

  if (step.kind === "activity" && step.guide) {
    void lessonGuide.load();
  }

  if (step.kind === "activity" && step.content.practice) {
    void practiceView.load();
    renderer.loadPractice();
  }
}

export function usePreloadActivityCanvases(steps: readonly PlayableLibraryStep[]) {
  useEffect(() => {
    for (const step of steps) {
      preloadActivityCanvas(step);
    }
  }, [steps]);
}
