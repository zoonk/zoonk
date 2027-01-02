import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type HeardLessonReview,
  type ReviewHeardLessonParams,
  reviewHeardLesson,
} from "@zoonk/ai/tasks/schools/review-heard-lesson";
import { type HeardReviewExpected, TEST_CASES } from "./test-cases";

const checkReview: TaskCodeChecks<HeardReviewExpected> = ({ output, testCase }) => {
  const { problems } = JSON.parse(output) as HeardLessonReview;
  const { planted } = testCase.expected ?? {};

  const found = problems
    .filter(({ stops }) => stops)
    .map((problem) => Object.values(problem).join(" ").toLowerCase());

  const passed = planted
    ? found.some((text) => planted.some((words) => text.includes(words)))
    : found.length === 0;

  const problem = planted
    ? `Lets the planted problem through (${planted.join(", ")})`
    : `Stops one that's ready: ${found.join(" | ")}`;

  return {
    judgedOutput: output,
    passed: passed ? 1 : 0,
    problems: passed ? [] : [problem],
    total: 1,
  };
};

export const reviewHeardLessonTask: Task<
  ReviewHeardLessonParams,
  HeardLessonReview,
  HeardReviewExpected
> = {
  codeChecks: checkReview,
  description:
    "Do a lesson for children who don't read yet as one of them, then say what would stop a child",
  generate: reviewHeardLesson,
  id: "review-heard-lesson",
  name: "Review a lesson that's heard",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writer fixes what it finds, and a lesson it stops is shown to no one",
    reason: "It's the last look before a child does it alone",
    waits: "Nobody: it's written ahead with the class",
  },
  testCases: TEST_CASES,
};
