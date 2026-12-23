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
  const known = reading.applicantsKnow?.toLowerCase() ?? "";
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
          {
            passed: expected.applicantsKnow
              ? expected.applicantsKnow.some((word) => known.includes(word))
              : known === "",
            problem: `Says applicants already know "${reading.applicantsKnow}"`,
          },
          ...(expected.unknown ?? []).map((word) => ({
            passed: !known.includes(word),
            problem: `Says applicants already know "${word}"`,
          })),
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
  {
    expectations:
      "Read only `applicantsKnow`, as someone who has to write lessons for whoever applies. Notice something the page doesn't require and the sentence says they have (a plus, something taught there, what such jobs usually ask), a requirement that's missing or put lower or higher than the page puts it, and a duty of the job taken for something they can already do, and one that says a language they speak or who the person is. It has to be null when the page lets anyone start.",
    id: "startsRight",
    label: "Says where applicants start",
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
    distribution: "shared",
    first: "quality",
    reads: "Everyone who opens the job, and the company",
    reason: "Read once for each posting, and shown under the company's name",
    waits: "Nobody: a company's jobs page is read once a day",
  },
  testCases: TEST_CASES,
};
