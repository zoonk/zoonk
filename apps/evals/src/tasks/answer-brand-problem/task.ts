import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type AnswerBrandProblemParams,
  answerBrandProblem,
} from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { type BrandAnswer, findBrandAnswerFlaws } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type AnswerBrandProblemExpected, TEST_CASES } from "./test-cases";

const checkAnswer: TaskCodeChecks<AnswerBrandProblemExpected> = ({ output, testCase }) => {
  const answer = JSON.parse(output) as BrandAnswer;
  const text = output.toLowerCase();
  const flaws = findBrandAnswerFlaws(answer);

  const checks = [
    { passed: flaws.length === 0, problem: flaws.join(" ") },
    {
      passed: answer.lessons.every((lesson) => lesson.description !== "" && lesson.canDo !== ""),
      problem: "A lesson says nothing about what it covers",
    },
    ...(testCase.expected?.absent ?? []).map((word) => ({
      passed: !text.includes(word.toLowerCase()),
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
      "Read the lessons in order as the customer with this need. Notice a step they'd still be missing at the end, a lesson they don't need, two that teach the same move, a background or product-tour lesson, and one about buying or booking.",
    id: "solvesNeed",
    label: "Solves the need",
  },
  {
    expectations:
      "Notice a button, a menu, a command, a number or a product feature the pages don't show, and a promise of a result. A customer follows it and finds nothing there.",
    id: "trueToPages",
    label: "True to the company's pages",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const answerBrandProblemTask: Task<
  AnswerBrandProblemParams,
  BrandAnswer,
  AnswerBrandProblemExpected
> = {
  codeChecks: checkAnswer,
  criteria: CRITERIA,
  description: "Write the 4 to 10 lessons that solve a customer's need with a company's products",
  generate: answerBrandProblem,
  id: "answer-brand-problem",
  latencyBudget: { p50: 8, p95: 14 },
  name: "Answer a customer's need",
  priorities: {
    comparison: {
      criteria: { plainLanguage: "counts", solvesNeed: "counts", trueToPages: "counts" },
      preference: "canBlock",
      trade: COMPARISON_TRADES.shared,
      weights: { trueToPages: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "Everyone who brings this need, and the company",
    reason: "Written once for each need, and every lesson paid for after it follows this list",
    waits: "The first person with the need watches the titles arrive",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkAnswer({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
