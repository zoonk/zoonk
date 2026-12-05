"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { usePlanScreen } from "../plan/plan-context";
import { type PlanDate, getPlanFinish, isPlanFinishLater } from "./phase-dates";

export function getLessonShare(phase: PlanPhaseView): number {
  if (phase.state === "done") {
    return 1;
  }

  return phase.lessonsTotal > 0 ? Math.min(1, phase.lessonsDone / phase.lessonsTotal) : 0;
}

export function useRoadmapFinish(): PlanDate | null {
  const { goal, paused, plan } = usePlanScreen();
  return getPlanFinish({ goalKind: goal.kind, paused, plan });
}

/** The finish row reads "Later" where the plan's finish lies past the years it lays out. */
export function useRoadmapFinishLater(): boolean {
  const { goal, paused, plan } = usePlanScreen();
  return isPlanFinishLater({ goalKind: goal.kind, paused, plan });
}
