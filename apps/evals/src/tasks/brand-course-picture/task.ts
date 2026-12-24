import { SHARED_LIBRARY_IMAGE, readEvalImage, saveEvalImage } from "@/lib/image-files";
import { judgeImage } from "@/lib/image-judge";
import { calculateScore } from "@/lib/score-calculation";
import { defineScoreCategories } from "@/lib/score-categories";
import { type Criterion, type Task, type TaskScorer, getJudgeExpectations } from "@/lib/types";
import { drawBrandCoursePicture } from "@zoonk/ai/tasks/brands/brand-course-picture";
import { type CoursePictureInput, TEST_CASES } from "./test-cases";

const TASK_ID = "brand-course-picture";

type CoursePictureOutput = { imagePath: string; subject: string };

const subjectCriterion = {
  expectations:
    "The one object asked for, recognizable at a glance on a phone, with real materials and wear. Notice a wrong or missing object, extra props and a broken shape. The poster's title sits on this picture, so a wrong object says the course is about something else.",
  id: "subject",
  label: "Shows the object",
} satisfies Criterion;

const backdropCriterion = {
  expectations:
    "A studio photograph on one even backdrop of the color asked for, edge to edge, with empty space on every side. Notice a room, a table edge, a horizon line, another color, a drawing or a render. Posters sit side by side, so one off the backdrop breaks the page.",
  id: "backdrop",
  label: "On the company's color",
} satisfies Criterion;

const textCriterion = {
  expectations:
    "No letters, numbers, logos or brand marks anywhere, the object included, no face, and no screen that shows an interface.",
  id: "text",
  label: "No text",
} satisfies Criterion;

const scoreCategories = defineScoreCategories([
  {
    ...subjectCriterion,
    expectations: `${subjectCriterion.expectations} A wrong object caps this at 3.`,
    weight: 40,
  },
  {
    ...backdropCriterion,
    expectations: `${backdropCriterion.expectations} A room or a visible edge caps this at 4.`,
    weight: 40,
  },
  {
    ...textCriterion,
    expectations: `${textCriterion.expectations} Any of them caps this at 3.`,
    weight: 20,
  },
]);

const scorePicture: TaskScorer = async ({ output, testCase }) => {
  const { imagePath, subject } = JSON.parse(output) as CoursePictureOutput;

  const judged = await judgeImage({
    expectations: getJudgeExpectations(testCase),
    image: await readEvalImage(imagePath),
    scene: subject,
    scoreCategories,
  });

  const categoryScores = judged.categoryScores ?? [];
  return { ...judged, score: calculateScore({ categoryScores, steps: judged.steps }) };
};

async function generate({
  color,
  model,
  runId,
  subject,
  useFallback,
}: CoursePictureInput & { model: string; runId: string; useFallback?: boolean }) {
  const { data, prompt, provenance } = await drawBrandCoursePicture({
    analytics: SHARED_LIBRARY_IMAGE,
    color,
    model,
    subject,
    useFallback,
  });

  const imagePath = await saveEvalImage({
    image: data.image.uint8Array,
    modelId: model,
    runId,
    taskId: TASK_ID,
  });

  return {
    data: { imagePath, subject },
    systemPrompt: "",
    usage: {
      images: provenance.usage.images,
      inputTokens: provenance.usage.inputTokens,
      outputTokens: provenance.usage.outputTokens,
    },
    userPrompt: prompt,
  };
}

export const brandCoursePictureTask: Task<CoursePictureInput, CoursePictureOutput> = {
  criteria: [subjectCriterion, backdropCriterion, textCriterion],
  description: "Photograph one object for a company's course, on the company's own color",
  generate,
  id: TASK_ID,
  name: "Company course picture",
  output: "image",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "Everyone who opens a company's page",
    reason: "About 15 for each company, each seen small beside a title that says the rest",
    waits: "The page is up without them, and they arrive one by one",
  },
  score: scorePicture,
  scoreCategories,
  skippedLanguages: {
    pt: "the writer names the object in English for every page, so the picture never reads another language",
  },
  testCases: TEST_CASES,
};
