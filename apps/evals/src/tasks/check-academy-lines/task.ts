import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type AcademyLineVerdict,
  type CheckAcademyLinesParams,
  checkAcademyLines,
} from "@zoonk/ai/tasks/brands/check-academy-lines";
import { type CheckAcademyLinesExpected, TEST_CASES } from "./test-cases";

type Verdicts = { courses: AcademyLineVerdict[] };

const checkVerdicts: TaskCodeChecks<CheckAcademyLinesExpected> = ({ output, testCase }) => {
  const { courses } = JSON.parse(output) as Verdicts;
  const { courses: given } = testCase.userInput as CheckAcademyLinesParams;
  const { keep = [], wrong = [] } = testCase.expected ?? {};
  const verdictOf = (number: number) => courses.find((course) => course.number === number)?.verdict;

  const checks = [
    { passed: courses.length === given.length, problem: "Doesn't return every course once" },
    {
      passed: courses.every(({ line, verdict }) => (verdict === "fix") === (line !== "")),
      problem: "A fix without its line, or a line without a fix",
    },
    ...wrong.map((number) => ({
      passed: verdictOf(number) === "fix" || verdictOf(number) === "drop",
      problem: `Misses the mistake in course ${number}`,
    })),
    ...keep.map((number) => ({
      passed: verdictOf(number) === "keep",
      problem: `Rejects the right line of course ${number}`,
    })),
  ];

  return {
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

export const checkAcademyLinesTask: Task<
  CheckAcademyLinesParams,
  Verdicts,
  CheckAcademyLinesExpected
> = {
  codeChecks: checkVerdicts,
  criteria: [
    {
      expectations:
        "Read each corrected line as an expert in the trade. Notice one that is still wrong, or so careful that it no longer tells anyone anything. The first misleads a customer, the second is a line nobody reads.",
      id: "fixes",
      label: "The corrected lines are right and still useful",
    },
  ],
  description: "Check that the useful line on each course of a company's academy is true and safe",
  generate: checkAcademyLines,
  id: "check-academy-lines",
  name: "Check an academy's lines",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Nobody directly: what it lets through is what customers read",
    reason: "A false or unsafe line on a company's page costs the company its customers' trust",
    waits: "Someone who typed their website watches the page fill up",
  },
  testCases: TEST_CASES,
};
