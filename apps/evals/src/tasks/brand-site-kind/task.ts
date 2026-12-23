import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type BrandSiteKind,
  type BrandSiteKindParams,
  type BrandSiteKindSchema,
  brandSiteKindClassifier,
  classifyBrandSiteKind,
} from "@zoonk/ai/tasks/brands/brand-site-kind";
import { TEST_CASES } from "./test-cases";

export type BrandSiteKindExpected = { kinds: readonly BrandSiteKind[] };

export const brandSiteKindTask: Task<
  BrandSiteKindParams,
  BrandSiteKindSchema,
  BrandSiteKindExpected
> = {
  description: "Tell whose website it is before making a page in its name",
  evaluate: createChoiceEvaluation({
    classifier: brandSiteKindClassifier,
    toOutput: (kind) => ({ kind }),
  }),
  generate: classifyBrandSiteKind,
  id: "brand-site-kind",
  name: "Brand site kind",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a site gets a public page",
    reason:
      "A wrong label publishes a page for a scam or turns a real company away; one short call for each site",
    waits: "Someone who typed their website waits for it before anything is written",
  },
  score: createDeterministicStringFieldScorer<BrandSiteKindExpected>({
    expectedLabel: "Expected kind",
    field: "kind",
    generatedLabel: "Generated kind",
    getAcceptedValues: (expected) => expected?.kinds ?? [],
  }),
  testCases: TEST_CASES,
};
