import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type ReadJobPosting,
  type ReadJobPostingParams,
  readJobPosting,
} from "@zoonk/ai/tasks/brands/read-job-posting";
import { type ReadJobPostingExpected, TEST_CASES } from "./test-cases";

const MIN_ASKS = 3;

const checkReading: TaskCodeChecks<ReadJobPostingExpected> = ({ output, testCase }) => {
  const reading = JSON.parse(output) as ReadJobPosting;
  const asks = JSON.stringify(reading.asks).toLowerCase();
  const expected = testCase.expected;
  const { languages } = testCase.userInput as ReadJobPostingParams;

  const checks = [
    {
      passed: reading.title === (expected?.title ?? null),
      problem: `Read the title as "${reading.title}"`,
    },
    ...(expected?.title
      ? [
          {
            passed: reading.place === (expected.place ?? null),
            problem: `Read the place as "${reading.place}"`,
          },
          ...languages.map((language) => ({
            passed: (reading.asks[language]?.length ?? 0) >= MIN_ASKS,
            problem: `Has too few lines in ${language}`,
          })),
        ]
      : []),
    ...(expected?.absent ?? []).map((word) => ({
      passed: !asks.includes(word.toLowerCase()),
      problem: `Asks for "${word}"`,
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
      "Read only the lines in `asks`, as someone who wonders whether to get ready for this job. Notice a main part of the work that's missing, a line the page doesn't support, a stock phrase that says nothing about this job, one that asks for years, papers or who the person is, and a line in another language that says something else or sounds translated.",
    id: "saysTheWork",
    label: "Says what the job asks for",
  },
];

export const readJobPostingTask: Task<
  ReadJobPostingParams,
  ReadJobPosting,
  ReadJobPostingExpected
> = {
  codeChecks: checkReading,
  criteria: CRITERIA,
  description: "Say whether a company's page is one open job, and what the job asks for",
  generate: readJobPosting,
  id: "read-job-posting",
  name: "Read a job posting",
  priorities: {
    comparison: {
      criteria: { saysTheWork: "counts" },
      preference: "canBlock",
      trade: COMPARISON_TRADES.shared,
    },
    distribution: "shared",
    first: "quality",
    reads: "Everyone who opens the job, and the company",
    reason: "Read once for each posting, and shown under the company's name",
    waits: "Nobody: a company's jobs page is read once a day",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkReading({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
