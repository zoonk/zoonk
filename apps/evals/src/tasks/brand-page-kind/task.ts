import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type BrandPageKind,
  type BrandPageKindParams,
  type BrandPageKindSchema,
  brandPageKindClassifier,
  classifyBrandPageKind,
} from "@zoonk/ai/tasks/research/brand-page-kind";
import { TEST_CASES } from "./test-cases";

export type BrandPageKindExpected = { kinds: readonly BrandPageKind[] };

export const brandPageKindTask: Task<
  BrandPageKindParams,
  BrandPageKindSchema,
  BrandPageKindExpected
> = {
  description:
    "Tell a brand's own product list or page about a product from partners, marketplaces, user pages and other companies' pages",
  evaluate: createChoiceEvaluation({
    classifier: brandPageKindClassifier,
    toOutput: (kind) => ({ kind }),
  }),
  generate: classifyBrandPageKind,
  id: "brand-page-kind",
  name: "Brand page kind",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code ties a product to its brand only on the brand's own pages",
    reason:
      "A wrong label either keeps a learner's product general or lets a user's page speak for a brand; one call per page, cheap either way",
    waits: "Product research waits on it before reading the product's pages",
  },
  score: createDeterministicStringFieldScorer<BrandPageKindExpected>({
    expectedLabel: "Expected kind",
    field: "kind",
    generatedLabel: "Generated kind",
    getAcceptedValues: (expected) => expected?.kinds ?? [],
  }),
  testCases: TEST_CASES,
};
