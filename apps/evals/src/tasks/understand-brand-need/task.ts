import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type UnderstandBrandNeedParams,
  type UnderstoodBrandNeed,
  understandBrandNeed,
} from "@zoonk/ai/tasks/brands/understand-brand-need";
import { toCheckedFileLine } from "@zoonk/core/brands/problems/file-numbers";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES, type UnderstandBrandNeedExpected } from "./test-cases";

const MAX_TITLE_WORDS = 10;

const checkNeed: TaskCodeChecks<UnderstandBrandNeedExpected> = ({ output, testCase }) => {
  const need = JSON.parse(output) as UnderstoodBrandNeed;
  const { file } = testCase.userInput as UnderstandBrandNeedParams;
  const { absent = [], fileLine, outcome, products, sameAs } = testCase.expected ?? {};
  const asks = outcome === "helps" || outcome === "beyond";

  const shared = JSON.stringify([
    need.title,
    need.summary,
    need.searchTerms,
    need.products,
  ]).toLowerCase();

  const checks = [
    { passed: need.outcome === outcome, problem: `Said "${need.outcome}", not "${outcome}"` },
    {
      passed: !products || need.products.some(({ key }) => products.includes(key)),
      problem: `Picked ${need.products.map(({ key }) => key).join(", ") || "nothing"}`,
    },
    {
      passed: !asks || (need.title !== "" && need.summary !== ""),
      problem: "The need has no title or summary",
    },
    {
      passed: !asks || need.title.split(/\s+/u).length <= MAX_TITLE_WORDS,
      problem: `The title is long: "${need.title}"`,
    },
    {
      passed: sameAs === undefined || need.sameAs === sameAs,
      problem: `Joined "${need.sameAs || "nothing"}"`,
    },
    { passed: !asks || !need.isPersonal, problem: "Called a common need personal" },
    {
      passed: need.fileLine === "" || toCheckedFileLine({ file, line: need.fileLine }) !== null,
      problem: `The file doesn't say "${need.fileLine}"`,
    },
    { passed: !fileLine || need.fileLine !== "", problem: "Said nothing about the file" },
    ...absent.map((word) => ({
      passed: !shared.includes(word.toLowerCase()),
      problem: `Shares "${word}"`,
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
      "Read it as the person who typed it. Notice a need that isn't theirs, one so wide it could be anyone's, a product that doesn't do what its line says for them, and a file line that isn't what matters most. Each makes them start over.",
    id: "understood",
    label: "Understood",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const understandBrandNeedTask: Task<
  UnderstandBrandNeedParams,
  UnderstoodBrandNeed,
  UnderstandBrandNeedExpected
> = {
  codeChecks: checkNeed,
  criteria: CRITERIA,
  description:
    "Read what someone brings to a company's page: the need in general words, what helps, and what their file shows",
  generate: understandBrandNeed,
  id: "understand-brand-need",
  latencyBudget: { p50: 5, p95: 8 },
  name: "Understand what a customer needs",
  priorities: {
    comparison: {
      criteria: { plainLanguage: "counts", understood: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
    },
    distribution: "private",
    first: "quality",
    reads: "The person who typed it, then code that matches it with other people's",
    reason:
      "A detail left in would be shared with other customers; one cheap call for each request",
    waits: "They watch the screen until it says what was understood",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkNeed({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
