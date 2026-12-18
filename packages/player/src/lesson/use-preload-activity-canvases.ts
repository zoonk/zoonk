"use client";

import { useEffect } from "react";
import { activityRenderers } from "../activities/activity-registry";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { simulationView } from "./steps/simulation/on-demand";

function canvasFor(step: PlayableLibraryStep) {
  if (step.kind === "simulation") {
    return simulationView;
  }

  if (step.kind === "activity") {
    return activityRenderers[step.content.template];
  }

  if (step.kind === "explanation" && step.content.explore) {
    return activityRenderers[step.content.explore.template];
  }

  return null;
}

export function usePreloadActivityCanvases(steps: readonly PlayableLibraryStep[]) {
  useEffect(() => {
    for (const step of steps) {
      void canvasFor(step)?.load();
    }
  }, [steps]);
}
