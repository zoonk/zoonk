import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type BrandAddressVerdict,
  type BrandAddressVerdictSchema,
  type CheckBrandAddressParams,
  brandAddressClassifier,
  checkBrandAddress,
} from "@zoonk/ai/tasks/brands/check-brand-address";
import { TEST_CASES } from "./test-cases";

export type BrandAddressExpected = { verdicts: readonly BrandAddressVerdict[] };

export const checkBrandAddressTask: Task<
  CheckBrandAddressParams,
  BrandAddressVerdictSchema,
  BrandAddressExpected
> = {
  description: "Tell whether an address a company picked reads as someone else's name",
  evaluate: createChoiceEvaluation({
    classifier: brandAddressClassifier,
    toOutput: (verdict) => ({ verdict }),
  }),
  generate: checkBrandAddress,
  id: "check-brand-address",
  latencyBudget: { p50: 1.5, p95: 3 },
  name: "Brand address",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a company may have the address",
    reason:
      "A wrong label lets a page sit at a bank's name or refuses an ordinary word; one short call for each name",
    waits: "Someone looks at the field they just typed in",
  },
  score: createDeterministicStringFieldScorer<BrandAddressExpected>({
    expectedLabel: "Expected verdict",
    field: "verdict",
    generatedLabel: "Generated verdict",
    getAcceptedValues: (expected) => expected?.verdicts ?? [],
  }),
  testCases: TEST_CASES,
};
