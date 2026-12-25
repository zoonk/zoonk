import { createBooleanScorer } from "@/lib/evaluation-routes";

export type BackgroundPlacementExpected = { covers: boolean };

export const scoreBackgroundPlacement = createBooleanScorer({
  field: "covers",
  labels: { no: "start from scratch", yes: "offer placement" },
  missedScore: { no: 0, yes: 0 },
});
