import { type Task } from "@/lib/types";
import {
  type PractitionerAudienceParams,
  type PractitionerAudienceResult,
  judgePractitionerAudience,
} from "@zoonk/ai/tasks/profile/practitioner-audience";
import { type PractitionerAudienceExpected, scorePractitionerAudience } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const practitionerAudienceTask: Task<
  PractitionerAudienceParams,
  PractitionerAudienceResult,
  PractitionerAudienceExpected
> = {
  description:
    "Decides whether a learner's work, studies or experience means a goal's lessons should be written for practitioners of its field",
  generate: judgePractitionerAudience,
  id: "practitioner-audience",
  latencyBudget: { p50: 2, p95: 4 },
  name: "Practitioner audience",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "Code decides whether the goal's lessons are written for practitioners",
    reason: "The learner waits for their plan to start; code checks the verdict",
    waits: "A learner waits in onboarding",
  },
  score: scorePractitionerAudience,
  testCases: TEST_CASES,
};
