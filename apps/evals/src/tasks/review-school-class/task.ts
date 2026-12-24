import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type ReviewSchoolClassParams,
  type SchoolClassReview,
  reviewSchoolClass,
} from "@zoonk/ai/tasks/schools/review-school-class";
import { type ReviewExpected, TEST_CASES } from "./test-cases";

const checkReview: TaskCodeChecks<ReviewExpected> = ({ output, testCase }) => {
  const review = JSON.parse(output) as SchoolClassReview;
  const { planted, untaughtPart } = testCase.expected ?? {};
  const stops = review.problems.filter((problem) => problem.stops);
  const untaught = review.parts.filter(({ isTaught }) => !isTaught).map(({ part }) => part);
  const found = stops.map((problem) => Object.values(problem).join(" ").toLowerCase());

  const checks = [
    planted
      ? {
          passed: found.some((text) => planted.some((words) => text.includes(words))),
          problem: `Lets the planted problem through (${planted.join(", ")})`,
        }
      : {
          passed: untaughtPart !== undefined || stops.length === 0,
          problem: `Stops a class that's ready: ${found.join(" | ")}`,
        },
    {
      passed: untaughtPart === undefined || untaught.includes(untaughtPart),
      problem: `Says part ${untaughtPart} is taught, which nobody does`,
    },
    {
      passed: untaughtPart !== undefined || untaught.length === 0,
      problem: `Says no student does part ${untaught.join(", ")}, which the class does`,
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

export const reviewSchoolClassTask: Task<
  ReviewSchoolClassParams,
  SchoolClassReview,
  ReviewExpected
> = {
  codeChecks: checkReview,
  description:
    "Read a class as a teacher who'd give it tomorrow: solve its questions, run its steps, and say what each part of the item has students do",
  generate: reviewSchoolClass,
  id: "review-school-class",
  name: "Review a class",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writer fixes what it finds, and a class it stops is shown to no one",
    reason: "It's the last look before a room of students",
    waits: "Nobody: units are written ahead of the class",
  },
  testCases: TEST_CASES,
};
