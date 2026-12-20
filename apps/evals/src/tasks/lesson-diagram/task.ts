import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { generateLessonDiagram } from "@zoonk/ai/tasks/images/lesson-diagram";
import { DiagramFlawError } from "@zoonk/core/library/media/_utils/diagram-shapes";
import { renderDiagram } from "@zoonk/core/library/media/_utils/render-diagram";
import { type LessonDiagramInput, TEST_CASES } from "./test-cases";

const TASK_ID = "lesson-diagram";
const USABLE_SCORE = 10;
const REJECTED_SCORE = 4;

type LessonDiagramOutput = { plan: string; problems: string[]; shapes: string };

/** What production would do with the drawing: refuse it in code, or reject it once it's looked at. */
async function findProblems({
  alt,
  diagram,
  language,
  regularTexts = [],
  scene,
}: LessonDiagramInput & {
  diagram: Awaited<ReturnType<typeof generateLessonDiagram>>["data"];
}): Promise<string[]> {
  const bold = diagram.labels
    .filter((label) => label.weight === "bold" && regularTexts.includes(label.text))
    .map((label) => `"${label.text}" is drawn bold, not as ordinary text`);

  if (bold.length > 0) {
    return bold;
  }

  try {
    const image = await renderDiagram({ canvas: "landscape", diagram, language, scene });

    const { data } = await checkLessonImage({
      alt,
      image: { data: image, mediaType: "image/png" },
      language,
      scene,
    });

    return data.passed ? [] : ["rejected by the picture check", ...data.problems];
  } catch (error) {
    if (error instanceof DiagramFlawError) {
      return [error.message];
    }

    throw error;
  }
}

async function generate({
  model,
  reasoning,
  regularTexts,
  useFallback,
  ...input
}: LessonDiagramInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const { data, ...run } = await generateLessonDiagram({
    ...input,
    model,
    palette: getImagePalette("science"),
    reasoning,
    useFallback,
  });

  const problems = await findProblems({ ...input, diagram: data, regularTexts });
  return { ...run, data: { plan: data.plan, problems, shapes: data.shapes } };
}

const scoreDiagram: TaskScorer = ({ output }) => {
  const { problems } = JSON.parse(output) as LessonDiagramOutput;

  return {
    ...createFixedScore({
      conclusion: problems.join(" ") || "None",
      score: problems.length === 0 ? USABLE_SCORE : REJECTED_SCORE,
    }),
    classification: {
      expected: "usable",
      predicted: problems.length === 0 ? "usable" : "rejected",
    },
  };
};

export const lessonDiagramTask: Task<LessonDiagramInput, LessonDiagramOutput> = {
  description: "Calculate and draw one exact lesson diagram from a structured scene",
  generate,
  id: TASK_ID,
  name: "Lesson diagram",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner counts, measures and follows what it shows",
    reason: "A mark in the wrong place teaches something false",
    waits: "A learner may be on the screen while it's drawn",
  },
  score: scoreDiagram,
  testCases: TEST_CASES,
};
