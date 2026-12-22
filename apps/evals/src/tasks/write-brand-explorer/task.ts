import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandExplorer,
  type WriteBrandExplorerParams,
  writeBrandExplorer,
} from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { buildExplorerActivity } from "@zoonk/core/library/brand-pages/explorer-activity";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

const checkExplorer: TaskCodeChecks<never> = ({ output }) => {
  const built = buildExplorerActivity(JSON.parse(output) as BrandExplorer);

  return {
    judgedOutput: output,
    passed: Number(built.ok),
    problems: built.ok ? [] : built.problems,
    total: 1,
  };
};

export const writeBrandExplorerTask: Task<WriteBrandExplorerParams, BrandExplorer, never> = {
  codeChecks: checkExplorer,
  criteria: [
    {
      expectations:
        "Check each cause and effect as an expert of the field, at every stop. Notice a bar that moves the wrong way, a sentence its bars contradict, advice about health or money, and anything that reads as a promise from the company.",
      id: "accuracy",
      label: "True and safe",
    },
    {
      expectations:
        "Move the control in your head. Notice a piece that would suit any company, an effect everyone already knows, a bar that only repeats the control, and one bar that is what the other leaves. The best has a sweet spot worth finding.",
      id: "worthPlaying",
      label: "Worth playing with",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Write the one interactive piece on a company's page: a control, bars and scenes",
  generate: writeBrandExplorer,
  id: "write-brand-explorer",
  latencyBudget: { p50: 6, p95: 9 },
  name: "Write a brand's piece to play with",
  priorities: {
    comparison: {
      criteria: { accuracy: "counts", plainLanguage: "counts", worthPlaying: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.shared,
      weights: { accuracy: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "The company first, then every customer who opens its page",
    reason: "The page's one thing to do; a wrong or borrowed idea makes the company look careless",
    waits: "The rest of the page shows while it's written",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkExplorer({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
