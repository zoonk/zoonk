import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type ReviewWritingTaskParams,
  type WritingTaskReview,
  reviewWritingTask,
} from "@zoonk/ai/tasks/schools/review-writing-task";
import { TEST_CASES, type TaskReviewExpected } from "./test-cases";

const checkReview: TaskCodeChecks<TaskReviewExpected> = ({ output, testCase }) => {
  const review = JSON.parse(output) as WritingTaskReview;
  const { isSkipped = false, planted } = testCase.expected ?? {};

  const found = review.problems
    .filter(({ stops }) => stops)
    .map((problem) => Object.values(problem).join(" ").toLowerCase());

  const checks = [
    planted
      ? {
          passed: found.some((text) => planted.some((words) => text.includes(words))),
          problem: `Lets the planted problem through (${planted.join(", ")})`,
        }
      : {
          passed: isSkipped || found.length === 0,
          problem: `Stops one that's ready: ${found.join(" | ")}`,
        },
    {
      passed: review.isAsked === !isSkipped,
      problem: isSkipped ? "Says it asks for the item" : "Says it doesn't ask for the item",
    },
  ];

  const failed = checks.filter(({ passed }) => !passed);

  return {
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map(({ problem }) => problem),
    total: checks.length,
  };
};

export const reviewWritingTaskTask: Task<
  ReviewWritingTaskParams,
  WritingTaskReview,
  TaskReviewExpected
> = {
  codeChecks: checkReview,
  description:
    "Read something to write as a teacher who'd give it tomorrow: start it as a student, and say whether it asks for what the item asks",
  generate: reviewWritingTask,
  id: "review-writing-task",
  name: "Review something to write",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writer fixes what it finds, and one it stops is shown to no one",
    reason: "It's the last look before a class writes",
    waits: "Nobody: it's written ahead with the class",
  },
  testCases: TEST_CASES,
};
