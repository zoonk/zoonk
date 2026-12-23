"use client";

import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";

/** Whether there's a day and a plan to open here: a guest who only sent a file has neither. */
export function useHasPlan(): boolean {
  const learner = useLearnerSummary();
  return learner.status === "ready" && learner.summary.activeGoalId !== null;
}
