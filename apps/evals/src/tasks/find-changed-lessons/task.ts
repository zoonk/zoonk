import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type ChangedLesson,
  type FindChangedLessonsParams,
  findChangedLessons,
} from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { z } from "zod";
import { type ChangedExpected, TEST_CASES } from "./test-cases";

type Output = { changed: ChangedLesson[] };

const outputSchema = z.object({
  changed: z.array(z.object({ lesson: z.int(), reason: z.string() })),
});

function findFlaws({
  expected: { changed: wrong, says = [] },
  output: { changed },
}: {
  expected: ChangedExpected;
  output: Output;
}): string[] {
  const found = changed.map(({ lesson }) => lesson);
  const reasons = changed.map(({ reason }) => reason);

  return [
    wrong.some((lesson) => !found.includes(lesson)) && "Left a wrong lesson standing",
    found.some((lesson) => !wrong.includes(lesson)) &&
      "Asked to rewrite a lesson that's still true",
    says.some((words) => reasons.every((reason) => !reason.includes(words))) &&
      "Didn't say what changed",
    reasons.some((reason) => /[—*]/u.test(reason)) && "Marks in the reason",
  ].filter((flaw) => typeof flaw === "string");
}

export const findChangedLessonsTask: Task<FindChangedLessonsParams, Output, ChangedExpected> = {
  description: "Find the lessons a changed company page makes wrong",
  generate: findChangedLessons,
  id: "find-changed-lessons",
  name: "Find changed lessons",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The person at the company who approves changes",
    reason:
      "A missed lesson keeps teaching the old fact, and a false one costs a person a review and a rewrite",
    waits: "Nobody: it runs after a page is read again",
  },
  score: ({ output, testCase }) => {
    const flaws = testCase.expected
      ? findFlaws({ expected: testCase.expected, output: outputSchema.parse(JSON.parse(output)) })
      : [];

    return createFixedScore({
      conclusion: flaws.length > 0 ? flaws.join(". ") : "None",
      score: flaws.length > 0 ? 1 : 10,
    });
  },
  testCases: TEST_CASES,
};
