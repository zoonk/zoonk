import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import {
  describeFigureTemplate,
  toFigureContent,
} from "@zoonk/core/lesson-questions/figures/figure-template";
import { validateExploreActivity } from "@zoonk/core/library/activities/validate-activity";
import { type DrawFigureCaseInput, type DrawFigureExpected, TEST_CASES } from "./test-cases";

const DRAWN_SCORE = 10;
const MISSING_NUMBERS_SCORE = 7;
const REFUSED_SCORE = 2;

type DrawFigureOutput = { fields: unknown; firstTry: string[]; problems: string[] };

function check({ fields, form }: { fields: unknown; form: DrawFigureCaseInput["form"] }) {
  const checked = validateExploreActivity(toFigureContent({ fields, form }));
  return checked.ok ? [] : checked.issues;
}

/**
 * What production does with a drawing: the lessons' validator checks it, and a refused one gets
 * one more try with what the validator found.
 */
async function generate({
  model,
  useFallback,
  ...input
}: DrawFigureCaseInput & { model: string; useFallback?: boolean }) {
  const template = describeFigureTemplate(input.form);
  const first = await drawFigure({ ...input, libraryInput: true, model, template, useFallback });
  const issues = check({ fields: first.data.fields, form: input.form });

  if (issues.length === 0) {
    return { ...first, data: { fields: first.data.fields, firstTry: [], problems: [] } };
  }

  const second = await drawFigure({
    ...input,
    earlier: first.data.fields,
    libraryInput: true,
    model,
    problems: issues,
    template,
    useFallback,
  });

  const firstTry = issues.map((issue) => `${issue.path}: ${issue.message}`);

  const problems = check({ fields: second.data.fields, form: input.form }).map(
    (issue) => `${issue.path}: ${issue.message}`,
  );

  return { ...second, data: { fields: second.data.fields, firstTry, problems } };
}

const scoreFigure: TaskScorer<DrawFigureExpected> = ({ output, testCase }) => {
  const { fields, problems } = JSON.parse(output) as DrawFigureOutput;
  const text = JSON.stringify(fields);
  const numbers = testCase.expected?.numbers ?? [];
  const missing = numbers.filter((value) => !text.includes(String(value)));

  if (problems.length > 0) {
    return createFixedScore({ conclusion: problems.join(" "), score: REFUSED_SCORE });
  }

  return createFixedScore({
    conclusion: missing.length > 0 ? `Missing the screen's ${missing.join(", ")}` : "None",
    score: missing.length > 0 ? MISSING_NUMBERS_SCORE : DRAWN_SCORE,
  });
};

export const drawFigureTask: Task<DrawFigureCaseInput, DrawFigureOutput, DrawFigureExpected> = {
  description:
    "Fill one of the lessons' activity templates to draw a lesson screen again, or what the buddy asked, checked by the lessons' validator",
  generate,
  id: "draw-figure",
  name: "Draw figure",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner moves the drawing on the buddy's change card or under its answer",
    reason:
      "A drawing the validator refuses leaves the card without its screen, and a wrong mark teaches something false",
    waits: "The learner waits on the card while it's drawn and checked",
  },
  score: scoreFigure,
  testCases: TEST_CASES,
};
