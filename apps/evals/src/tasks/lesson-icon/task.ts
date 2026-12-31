import { SHARED_LIBRARY_IMAGE, readEvalImage, saveEvalImage } from "@/lib/image-files";
import { type Criterion, type Task, type TaskCodeChecks } from "@/lib/types";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { toIconFiles } from "@zoonk/core/library/icons/_utils/icon-files";
import { safeAsync } from "@zoonk/utils/error";
import { type LessonIconInput, TEST_CASES } from "./test-cases";

const TASK_ID = "lesson-icon";

type LessonIconOutput = { imagePath: string; subject: string };

const LESSON_ICON_CRITERIA: Criterion[] = [
  {
    expectations:
      "The drawing is the thing its name means, in the sense its other words give, as most people picture it: whole and in its usual state. Someone who sees it small beside a text about that thing knows at a glance what it is. Every lesson that asks for the name shows this one drawing, so one that shows a special case (empty, broken, squashed, two of them), another meaning of the word or an unrelated thing is wrong in all of them.",
    id: "subject",
    label: "Shows what its name says",
  },
  {
    expectations:
      "The house style: one subject with an even, bold black outline and flat, light fills, with nothing behind it. Notice a dark or solid fill on something light or see-through, shading, a scene, a frame or a painted background. Icons sit side by side on a lesson's map, so one off the style looks broken next to the others.",
    id: "style",
    label: "House style",
  },
  {
    expectations:
      "The same drawing serves lessons in every language and country, so it has no words, numbers or currency signs, unless the subject is itself a written mark, and nothing of one country, such as its flag's colors. A thing without a face gets none.",
    id: "neutral",
    label: "Fits every language and country",
  },
];

/** The file step production runs on every drawing before it joins the library. */
const checkIconFiles: TaskCodeChecks = async ({ output }) => {
  const { imagePath } = JSON.parse(output) as LessonIconOutput;
  const { error } = await safeAsync(async () => toIconFiles(await readEvalImage(imagePath)));
  return { passed: error ? 0 : 1, problems: error ? [error.message] : [], total: 1 };
};

async function generate({
  model,
  need,
  runId,
  useFallback,
}: LessonIconInput & { model: string; runId: string; useFallback?: boolean }) {
  const generated = await generateLessonIconImage({
    analytics: SHARED_LIBRARY_IMAGE,
    model,
    need,
    useFallback,
  });

  if (!generated) {
    throw new Error(`${model} refused to draw ${need.name}`);
  }

  const { data, prompt, provenance } = generated;

  const imagePath = await saveEvalImage({
    image: data.image.uint8Array,
    modelId: model,
    runId,
    taskId: TASK_ID,
  });

  return {
    data: { imagePath, subject: need.name },
    systemPrompt: "",
    usage: provenance.usage,
    userPrompt: prompt,
  };
}

export const lessonIconTask: Task<LessonIconInput, LessonIconOutput> = {
  codeChecks: checkIconFiles,
  criteria: LESSON_ICON_CRITERIA,
  description: "Draw the one icon every lesson that asks for its name shows",
  generate,
  id: TASK_ID,
  name: "Lesson icon",
  output: "image",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "Learners see the icon beside a screen's text and on the lesson's map",
    reason: "A small picture reused by every lesson that asks for its name",
    waits: "A learner opening the lesson can wait for its icons",
  },
  skippedLanguages: { pt: "an icon's name and search words are English in every lesson" },
  testCases: TEST_CASES,
};
