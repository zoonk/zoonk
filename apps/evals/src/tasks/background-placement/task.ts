import { type Task } from "@/lib/types";
import {
  type BackgroundPlacementParams,
  type BackgroundPlacementResult,
  judgeBackgroundPlacement,
} from "@zoonk/ai/tasks/profile/background-placement";
import { type BackgroundPlacementExpected, scoreBackgroundPlacement } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const backgroundPlacementTask: Task<
  BackgroundPlacementParams,
  BackgroundPlacementResult,
  BackgroundPlacementExpected
> = {
  description:
    "Decides whether a learner who knows nothing of a goal yet has a job or studies in its field, so setup offers them placement",
  generate: judgeBackgroundPlacement,
  id: "background-placement",
  latencyBudget: { p50: 2, p95: 4 },
  name: "Background placement",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "Code decides whether setup offers placement",
    reason: "The learner waits for the next setup screen; code checks the verdict",
    waits: "A learner waits in onboarding",
  },
  score: scoreBackgroundPlacement,
  testCases: TEST_CASES,
};
