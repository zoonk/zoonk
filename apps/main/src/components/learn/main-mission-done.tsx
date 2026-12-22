"use client";

import { MissionDoneProvider } from "@zoonk/learn/missions/mission-done-layer";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";

/** Where a write on an app page plays the mission it finished. */
export function MainMissionDone({ children }: { children: React.ReactNode }) {
  const learner = useLearnerSummary();
  const summary = learner.status === "ready" ? learner.summary : null;

  return (
    <MissionDoneProvider
      buddy={summary?.buddy ?? null}
      soundsEnabled={summary?.soundsEnabled ?? false}
    >
      {children}
    </MissionDoneProvider>
  );
}
