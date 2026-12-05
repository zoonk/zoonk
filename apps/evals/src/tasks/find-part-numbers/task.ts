import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type PartNumbersEvalInput,
  type PartNumbersEvalOutput,
  generatePartNumbers,
} from "./generate";
import { TEST_CASES } from "./test-cases";

type Numbers = { maxPoints: number | null; questions: number | null };

/**
 * What production should store for each subject, by part, after code checks each number; a subject
 * left out should store nothing.
 */
export type PartNumbersExpected = Record<string, Record<string, Numbers>>;

const MIN_SCORE = 2;
const SCORE_RANGE = 8;

function parseOutput(output: string): PartNumbersEvalOutput | null {
  try {
    return JSON.parse(output) as PartNumbersEvalOutput;
  } catch {
    return null;
  }
}

/** The same numbers give the same text, whatever order the parts come in. */
function toKey(numbers: Record<string, Numbers> | undefined): string {
  return JSON.stringify(
    Object.entries(numbers ?? {})
      .toSorted(([first], [second]) => first.localeCompare(second))
      .map(([part, { maxPoints, questions }]) => [part, maxPoints, questions]),
  );
}

const scorePartNumbers: TaskScorer<PartNumbersExpected> = ({ output, testCase }) => {
  const parsed = parseOutput(output);
  const expected = testCase.expected;
  const input = testCase.userInput as PartNumbersEvalInput | undefined;

  if (!parsed?.kept || !expected || !input) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const subjects = input.subjects.map((subject) => subject.name);

  const misses = subjects.flatMap((subject) => {
    const found = toKey(parsed.kept[subject]);
    const wanted = toKey(expected[subject]);
    return found === wanted ? [] : [`${subject}: ${found} instead of ${wanted}`];
  });

  const right = subjects.length - misses.length;

  return createFixedScore({
    conclusion: [`Subjects ${right}/${subjects.length}`, ...misses].join(". "),
    score: MIN_SCORE + SCORE_RANGE * (subjects.length === 0 ? 1 : right / subjects.length),
  });
};

export const findPartNumbersTask: Task<
  PartNumbersEvalInput,
  PartNumbersEvalOutput,
  PartNumbersExpected
> = {
  description:
    "Read a subject's questions and points in each counted part of an exam that tests it, quoting the passage, and none the documents don't state for that part",
  generate: generatePartNumbers,
  id: "find-part-numbers",
  name: "Find part numbers",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "The planner splits each part's share of the final score among the subjects it tests by these numbers",
    reason:
      "A number from the other part, or one nobody stated, gives a subject the wrong share of every learner's study time",
    waits: "Read with the exam's notice before learners plan",
  },
  score: scorePartNumbers,
  testCases: TEST_CASES,
};
