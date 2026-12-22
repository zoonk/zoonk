import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import {
  describeFigureTemplate,
  validateFigure,
} from "@zoonk/core/lesson-questions/figures/figure-template";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type DrawingInput, TEST_CASES } from "./test-cases";

type Output = Awaited<ReturnType<typeof drawFigure>>["data"];
type Expected = { decline: boolean };

const checkDrawing: TaskCodeChecks<Expected> = ({ output, testCase }) => {
  const { brief, language } = testCase.userInput as DrawingInput;
  const { fields } = JSON.parse(output) as Output;

  if (testCase.expected?.decline) {
    const problems = fields === null ? [] : ["The form does not fit this explanation."];
    return { judgedOutput: output, passed: Number(problems.length === 0), problems, total: 1 };
  }

  const checked = validateFigure({ fields, form: brief, language });

  return {
    judgedOutput: checked.ok ? JSON.stringify(checked.content) : output,
    passed: Number(checked.ok),
    problems: checked.ok ? [] : checked.issues.map((issue) => `${issue.path}: ${issue.message}`),
    total: 1,
  };
};

export const drawFigureTask: Task<DrawingInput, Output, Expected> = {
  codeChecks: checkDrawing,
  criteria: [
    {
      expectations:
        "Check the case, quantities, labels and formulas at the start and as the controls move. An invented date, misleading scale or wrong result teaches a false fact.",
      id: "accuracy",
      label: "Faithful to the explanation",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description:
    "Redraw a lesson explanation in the form the learner requested, or decline when it cannot fit.",
  generate: ({ brief, ...input }) =>
    drawFigure({ ...input, brief, template: describeFigureTemplate(brief) }),
  id: "draw-figure",
  name: "Draw a tutor figure",
  priorities: {
    comparison: {
      criteria: { accuracy: "counts", plainLanguage: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
      weights: { accuracy: 3 },
    },
    distribution: "private",
    first: "quality",
    reads: "A learner looking at a second view of a lesson on a phone",
    reason: "An unusable drawing leaves the learner with only the original view.",
    waits: "The learner can continue while the drawing is made.",
  },
  score: async ({ criteria, output, testCase }) => {
    if (testCase.expected?.decline) {
      const { passed, problems } = await checkDrawing({ output, testCase });
      return createFixedScore({ conclusion: problems[0] ?? "Declined", score: passed ? 10 : 1 });
    }

    return scoreWithCodeChecks({
      check: (value) => checkDrawing({ output: value, testCase }),
      criteria,
      output,
      testCase,
    });
  },
  testCases: TEST_CASES,
};
