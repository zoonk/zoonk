import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type CheckScreenFigureParams,
  checkScreenFigure,
} from "@zoonk/ai/tasks/tutor/check-screen-figure";
import { chartMismatch } from "@zoonk/core/lesson-questions/figures/figure-at-start";
import { type FigureContent } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { TEST_CASES } from "./test-cases";

type Verdict = Awaited<ReturnType<typeof checkScreenFigure>>["data"];

export const checkScreenFigureTask: Task<CheckScreenFigureParams, Verdict, boolean> = {
  description:
    "Catch contradictions in a new view of an explanation before showing it to a learner.",
  generate: checkScreenFigure,
  id: "check-screen-figure",
  name: "Check a tutor figure",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The drawing workflow publishes a figure only if this check accepts it.",
    reason:
      "A false acceptance teaches a wrong fact. A false rejection can leave the explanation without a drawing.",
    waits: "The learner can continue while the drawing is checked.",
  },
  score: ({ output, testCase }) => {
    const { contradiction, pairs } = JSON.parse(output) as Verdict;
    const { content } = testCase.userInput as { content?: FigureContent };
    const problem = contradiction || (content && chartMismatch({ content, pairs: pairs ?? [] }));

    return createFixedScore({
      conclusion: problem || "Accepted",
      score: Boolean(problem) === testCase.expected ? 10 : 1,
    });
  },
  testCases: TEST_CASES,
};
