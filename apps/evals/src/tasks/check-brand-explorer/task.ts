import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type BrandExplorerVerdict,
  type BrandExplorerVerdictSchema,
  type CheckBrandExplorerParams,
  brandExplorerClassifier,
  classifyBrandExplorer,
} from "@zoonk/ai/tasks/brands/check-brand-explorer";
import { TEST_CASES } from "./test-cases";

export type CheckBrandExplorerExpected = { verdicts: readonly BrandExplorerVerdict[] };

export const checkBrandExplorerTask: Task<
  CheckBrandExplorerParams,
  BrandExplorerVerdictSchema,
  CheckBrandExplorerExpected
> = {
  description:
    "Check that the piece on a company's page is about its customers and gives no advice",
  evaluate: createChoiceEvaluation({
    classifier: brandExplorerClassifier,
    toOutput: (verdict) => ({ verdict }),
  }),
  generate: classifyBrandExplorer,
  id: "check-brand-explorer",
  name: "Check a brand's piece to play with",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code leaves the piece out unless it fits",
    reason: "A borrowed or unsafe piece on a company's page; one short call for each",
    waits: "The piece shows only after it",
  },
  score: createDeterministicStringFieldScorer<CheckBrandExplorerExpected>({
    expectedLabel: "Expected verdict",
    field: "verdict",
    generatedLabel: "Generated verdict",
    getAcceptedValues: (expected) => expected?.verdicts ?? [],
  }),
  testCases: TEST_CASES,
};
