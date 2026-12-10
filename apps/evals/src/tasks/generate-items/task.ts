import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type OptionalCountry, type Task } from "@/lib/types";
import { type GenerateItemsParams, type generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { readCriteria } from "../plain-language-criterion";
import { GENERATE_ITEMS_SCORE_CATEGORIES } from "./score-categories";
import { checkGeneratedItems, scoreGeneratedItems } from "./scorer";
import { type GenerateItemsExpected, TEST_CASES } from "./test-cases";
import { generateItemsWithDrawings } from "./with-drawings";

export const generateItemsTask: Task<
  OptionalCountry<GenerateItemsParams>,
  Awaited<ReturnType<typeof generateItems>>["data"],
  GenerateItemsExpected
> = {
  codeChecks: checkGeneratedItems,
  criteria: readCriteria(GENERATE_ITEMS_SCORE_CATEGORIES),
  description:
    "Write practice and exam items for a skill and format: code checks (one right answer, distinct options, a misconception per wrong option, math recomputed), then a judge on correctness and exam realism",
  generate: (input) => generateItemsWithDrawings({ ...input, country: input.country ?? null }),
  id: "generate-items",
  name: "Generate items",
  priorities: {
    comparison: {
      criteria: {
        correctness: "counts",
        misconceptionsAndFeedback: "counts",
        realism: "counts",
        skillFit: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.shared,
      weights: { correctness: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "A learner answers the questions and reads their feedback",
    reason: "Shared items: a wrong key reaches every learner",
    waits: "Prepared ahead or in the background",
  },
  requiresAnswerKeyCheck: true,
  score: scoreGeneratedItems,
  scoreCategories: GENERATE_ITEMS_SCORE_CATEGORIES,
  testCases: TEST_CASES,
};
