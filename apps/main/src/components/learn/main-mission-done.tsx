"use client";

import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { MissionDoneProvider } from "@zoonk/learn/missions/mission-done-layer";

/** Where a write on an app page plays the mission it finished. */
export function MainMissionDone({ children }: { children: React.ReactNode }) {
  const learner = useLearnerSummary();

  return (
    <MissionDoneProvider buddy={learner.status === "ready" ? learner.summary.buddy : null}>
      {children}
    </MissionDoneProvider>
  );
}
