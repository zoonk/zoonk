import { type CodeCheckResult, type Task } from "@/lib/types";
import { type DrawLessonParams, drawLesson } from "@zoonk/ai/tasks/drawn-lesson/draw-lesson";
import { readDraft } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { recordDrawing } from "@zoonk/core/library/drawings/program/record-drawing";
import { DRAWN_LESSONS } from "./drawn-lessons";

type DrawLessonOutput = { answer: string };

const CHECKS = 3;

/** Whether it runs and does what its plan says. What it looks like takes a person or a model with eyes. */
async function checkDrawing({ output }: { output: string }): Promise<CodeCheckResult> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What this task's `generate` returned.
  const { answer } = JSON.parse(output) as DrawLessonOutput;
  const draft = readDraft(answer);

  if (!draft) {
    return { passed: 0, problems: ["the plan or the program is missing"], total: CHECKS };
  }

  const { cases, problems: broken } = await recordDrawing(draft.program);

  const problems = [
    ...broken,
    ...(cases.length === draft.plan.cases.length
      ? []
      : [`${String(cases.length)} cases drawn, ${String(draft.plan.cases.length)} planned`]),
  ];

  return { passed: Math.max(1, CHECKS - problems.length), problems, total: CHECKS };
}

export const drawLessonTask: Task<Pick<DrawLessonParams, "brief">, DrawLessonOutput> = {
  codeChecks: checkDrawing,
  criteria: [
    {
      expectations:
        "Somebody new to the subject sees what happens and why without reading a word: the thing itself is drawn, each case ends in a picture that's clearly different, and what decides it is what moves or lights up. Nothing overlaps, sits outside its panel or is too small to read on a phone. A picture that needs its caption, or whose cases look alike, teaches nothing.",
      id: "picture",
      label: "The picture teaches it",
    },
    {
      expectations:
        "Every number, order, position and result it draws is right, in every place a learner can reach, not only in the cases it plans.",
      id: "accuracy",
      label: "Accuracy",
    },
  ],
  description: "Draw the one moving picture a lesson is taught on, as a small program",
  generate: async (input) => {
    const { text, ...call } = await drawLesson({ ...input, libraryInput: true });
    return { ...call, data: { answer: text } };
  },
  id: "draw-lesson",
  name: "Lesson drawing",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner looks at it on almost every screen of the lesson",
    reason: "Three are drawn at once and the best is kept, so a cheap model gets three tries",
    waits: "A learner may be waiting for the lesson",
  },
  testCases: DRAWN_LESSONS.map(({ brief, id }) => ({ id, userInput: { brief } })),
};
