import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type QuickChart,
  type QuickExplanation,
  type QuickExplanationParams,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { checkQuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation-checks";
import { toCheckedChart } from "@zoonk/core/brands/problems/file-numbers";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type BrandFirstStopExpected, TEST_CASES } from "./test-cases";

type FirstStop = QuickExplanation & { chart: QuickChart | null };

async function writeFirstStop(params: QuickExplanationParams) {
  const { chart = null, data, ...run } = await generateQuickExplanation(params);
  return { ...run, data: { ...data, chart } };
}

const checkFirstStop: TaskCodeChecks<BrandFirstStopExpected> = ({ output, testCase }) => {
  const { chart, ...story } = JSON.parse(output) as FirstStop;
  const { material } = testCase.userInput as QuickExplanationParams;
  const { absent = [], chart: wantsChart } = testCase.expected ?? {};
  const flaws = checkQuickExplanation(story);

  const drawn =
    chart && material && toCheckedChart({ chart, file: { id: "file", text: material } });

  const checks = [
    { passed: flaws.length === 0, problem: flaws.join(" ") },
    { passed: !chart || Boolean(drawn), problem: "The chart has a number the file doesn't" },
    { passed: !wantsChart || chart !== null, problem: "No chart of the file's numbers" },
    ...absent.map((word) => ({
      passed: !output.toLowerCase().includes(word),
      problem: `Holds "${word}"`,
    })),
  ];

  return {
    judgedOutput: output,
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

const CRITERIA = [
  {
    expectations:
      "Read it as the person who wrote the question. Notice a story about somebody else, a fact about them they never gave, a number that isn't theirs, and a general lecture. Each says nobody read what they sent.",
    id: "aboutThem",
    label: "About their own case",
  },
  {
    expectations:
      "Notice a wrong explanation of why it happens, and a product said to do what its line doesn't.",
    id: "accurate",
    label: "Accurate",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const brandFirstStopTask: Task<QuickExplanationParams, FirstStop, BrandFirstStopExpected> = {
  codeChecks: checkFirstStop,
  criteria: CRITERIA,
  description: "Write the private opening of a company's plan from one person's words and file",
  generate: writeFirstStop,
  id: "brand-first-stop",
  latencyBudget: { p50: 15, p95: 23 },
  name: "Open a plan on someone's own case",
  priorities: {
    comparison: {
      criteria: { aboutThem: "counts", accurate: "counts", plainLanguage: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
      weights: { accurate: 3 },
    },
    distribution: "private",
    first: "quality",
    reads: "One person, on the first screen of their plan",
    reason: "It's what shows someone that the plan is about them; one call for each plan",
    waits: "They wait on it after starting their plan",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkFirstStop({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
