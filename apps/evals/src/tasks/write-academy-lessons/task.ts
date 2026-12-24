import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type BrandAnswer, findPromiseFlaws } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import {
  type WriteAcademyLessonsParams,
  writeAcademyLessons,
} from "@zoonk/ai/tasks/brands/write-academy-lessons";
import { checkBrandPath } from "../_fixtures/check-brand-path";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type AcademyLessonsExpected, TEST_CASES } from "./test-cases";

/** The task sets the titles itself and fails on another count, so what's left is what each teaches. */
const checkLessons: TaskCodeChecks<AcademyLessonsExpected> = (run) =>
  checkBrandPath({
    ...run,
    findFlaws: ({ lessons }) =>
      findPromiseFlaws({ lessons, promised: run.testCase.expected?.promised ?? [] }),
  });

const CRITERIA = [
  {
    expectations:
      "Read each lesson's title as the person who pressed Start, then what it covers. Notice one that teaches something else or wider than its title, two that teach the same move, and a promise the last lesson leaves open.",
    id: "keepsThePromise",
    label: "Teaches what the page promised",
  },
  {
    expectations:
      "Notice a button, a menu, a number or a product feature the pages don't show, and a product named in a lesson that has no part for it.",
    id: "trueToPages",
    label: "True to the company's pages",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeAcademyLessonsTask: Task<
  WriteAcademyLessonsParams,
  BrandAnswer,
  AcademyLessonsExpected
> = {
  codeChecks: checkLessons,
  criteria: CRITERIA,
  description: "Work out what each lesson a company's course promises teaches",
  generate: writeAcademyLessons,
  id: "write-academy-lessons",
  latencyBudget: { p50: 8, p95: 14 },
  name: "Name a course's lessons",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Everyone who starts the course",
    reason: "Written once for each course, and every lesson paid for after it follows this list",
    waits: "The first person to start the course",
  },
  testCases: TEST_CASES,
};
