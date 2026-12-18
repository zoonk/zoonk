import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ScreenFigureCheck,
  checkScreenFigure,
} from "@zoonk/ai/tasks/tutor/check-screen-figure";
import { describeFigureAtStart } from "@zoonk/core/lesson-questions/figures/figure-at-start";
import { validateExploreActivity } from "@zoonk/core/library/activities/validate-activity";
import {
  type CheckScreenFigureCaseInput,
  type CheckScreenFigureExpected,
  TEST_CASES,
} from "./test-cases";

const RIGHT_SCORE = 10;
const WRONG_SCORE = 2;

function label(sendsBack: boolean): string {
  return sendsBack ? "sends back" : "keeps";
}

/** The figure as production checks it: validated by the lessons' validator, then read at its start. */
function generate({
  figure,
  model,
  useFallback,
  ...input
}: CheckScreenFigureCaseInput & { model: string; useFallback?: boolean }) {
  const checked = validateExploreActivity(figure);

  if (!checked.ok) {
    throw new Error(`The case's figure doesn't validate: ${JSON.stringify(checked.issues)}`);
  }

  return checkScreenFigure({
    ...input,
    figureAtStart: describeFigureAtStart(checked.content),
    libraryInput: true,
    model,
    useFallback,
  });
}

const scoreCheck: TaskScorer<CheckScreenFigureExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no label.`);
  }

  const check = JSON.parse(output) as ScreenFigureCheck;
  const sendsBack = Boolean(check.contradiction ?? check.givesAway);
  const { expected } = testCase;

  return {
    ...createFixedScore({
      conclusion: `${label(sendsBack)} (${check.contradiction ?? "agrees"}; ${check.givesAway ?? "keeps the decision open"}); expected ${label(expected.sendsBack)}.`,
      score: sendsBack === expected.sendsBack ? RIGHT_SCORE : WRONG_SCORE,
    }),
    classification: { expected: label(expected.sendsBack), predicted: label(sendsBack) },
  };
};

export const checkScreenFigureTask: Task<
  CheckScreenFigureCaseInput,
  ScreenFigureCheck,
  CheckScreenFigureExpected
> = {
  description:
    "Check a figure drawn again for a lesson screen at its start: it agrees with the lesson's words and, before a decision, doesn't show what decides it",
  generate,
  id: "check-screen-figure",
  name: "Check screen figure",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "Code sends a figure that disagrees or gives the decision away to the drawing's fix round",
    reason:
      "A figure that leads a screen and contradicts it, or teaches the answer before the decision, breaks the lesson for every learner it's shared with",
    waits: "The learner waits on a change card's drawing, which this check follows",
  },
  score: scoreCheck,
  testCases: TEST_CASES,
};
