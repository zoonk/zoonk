import { SHARED_LIBRARY_IMAGE, readEvalImage, saveEvalImage } from "@/lib/image-files";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type ImageScene, describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { drawImage, reviewImage } from "@zoonk/core/library/media/_utils/draw-image";
import {
  planLibraryImageScene,
  planSceneAgain,
} from "@zoonk/core/library/media/_utils/plan-library-image";
import { type LessonPictureInput, TEST_CASES } from "./test-cases";

const TASK_ID = "lesson-picture";
const KEPT_SCORE = 10;
const LOST_SCORE = 0;

/** The workflow runtime's default `maxRetries`, which a redraw step code refuses spends. */
const REDRAW_STEP_TRIES = 4;

type Attempt = { imagePath: string | null; problems: string[]; scene: string; usable: boolean };

type LessonPictureOutput = { attempts: Attempt[]; kept: boolean };

type Draw = { model: string; runId: string } & Pick<
  LessonPictureInput,
  "alt" | "category" | "language"
>;

type DrawScene = Omit<Draw, "model" | "runId"> & {
  corrections: readonly string[];
  /** A first drawing code refuses is drawn again told what was wrong; a redraw step's retry isn't. */
  learnsFromFlaws: boolean;
  scene: ImageScene;
  tries: number;
};

/** A drawing code refuses is drawn again with what was wrong, one after another, as production does. */
async function drawUsable({
  alt,
  category,
  corrections,
  flaws = [],
  language,
  learnsFromFlaws,
  scene,
  tries,
}: DrawScene & { flaws?: string[] }): Promise<{ image: Uint8Array } | { flaws: string[] }> {
  const drawn = await drawImage({
    alt,
    analytics: SHARED_LIBRARY_IMAGE,
    canvas: "landscape",
    corrections: learnsFromFlaws ? [...corrections, ...flaws] : corrections,
    language,
    palette: getImagePalette(category),
    scene,
  });

  if (!("flaw" in drawn)) {
    return { image: drawn.image };
  }

  const seen = [...flaws, drawn.flaw];

  return seen.length < tries
    ? drawUsable({
        alt,
        category,
        corrections,
        flaws: seen,
        language,
        learnsFromFlaws,
        scene,
        tries,
      })
    : { flaws: seen };
}

/** The picture as production stores it, on white, so the check reads the same compressed file it reads. */
async function drawAndCheck({ model, runId, ...input }: Draw & DrawScene): Promise<Attempt> {
  const scene = describeImageScene(input.scene);
  const drawn = await drawUsable(input);

  if ("flaws" in drawn) {
    return { imagePath: null, problems: drawn.flaws, scene, usable: false };
  }

  const imagePath = await saveEvalImage({
    background: "white",
    image: drawn.image,
    modelId: model,
    runId,
    taskId: TASK_ID,
  });

  const review = await reviewImage({
    alt: input.alt,
    analytics: SHARED_LIBRARY_IMAGE,
    image: { data: await readEvalImage(imagePath), mediaType: "image/webp" },
    language: input.language,
    scene: input.scene,
  });

  return { imagePath, problems: review.problems, scene, usable: review.usable };
}

/**
 * Mirrors a lesson picture's life: `resolvePicture` draws the plan once more when code refuses the
 * drawing, `checkPicture` (the API's picture-check workflow) plans a rejected picture again from its
 * alt and what the check found, and keeps the redraw only if it passes. `model` plans the scene;
 * every other call runs its production model.
 */
async function generate({
  alt,
  category,
  context,
  language,
  model,
  request,
  runId,
  screenText,
  useFallback,
}: LessonPictureInput & { model: string; runId: string; useFallback?: boolean }) {
  const draw = { alt, category, language, model, runId };

  const scene = await planLibraryImageScene({
    alt,
    analytics: SHARED_LIBRARY_IMAGE,
    context,
    language,
    model,
    request,
    screenText,
    textAllowed: true,
    useFallback,
  });

  const first = await drawAndCheck({
    ...draw,
    corrections: [],
    learnsFromFlaws: true,
    scene,
    tries: 2,
  });

  const attempts = [first];

  if (first.usable) {
    return result({ attempts, kept: true });
  }

  if (!first.imagePath) {
    return result({ attempts, kept: false });
  }

  const replanned = await planSceneAgain({
    alt,
    analytics: SHARED_LIBRARY_IMAGE,
    findings: first.problems,
    language,
    model,
    scene,
    useFallback,
  });

  const second = await drawAndCheck({
    ...draw,
    corrections: first.problems,
    learnsFromFlaws: false,
    scene: replanned,
    tries: REDRAW_STEP_TRIES,
  });

  attempts.push(second);
  return result({ attempts, kept: second.usable });
}

function result(data: LessonPictureOutput) {
  return {
    data,
    systemPrompt: "",
    usage: { inputTokens: undefined, outputTokens: undefined },
    userPrompt: data.attempts.map((attempt) => attempt.scene).join("\n\n"),
  };
}

const scorePicture: TaskScorer = ({ output }) => {
  const { attempts, kept } = JSON.parse(output) as LessonPictureOutput;
  const problems = attempts.flatMap((attempt) => attempt.problems);

  return {
    ...createFixedScore({
      conclusion: kept
        ? `Kept after ${String(attempts.length)} plan${attempts.length > 1 ? "s" : ""}. ${problems.join(" ")}`.trim()
        : `Lost: ${problems.join(" ")}`,
      score: kept ? KEPT_SCORE : LOST_SCORE,
    }),
    classification: { expected: "kept", predicted: kept ? "kept" : "lost" },
  };
};

export const lessonPictureTask: Task<LessonPictureInput, LessonPictureOutput> = {
  description:
    "Plan, draw, check and redraw a lesson picture as production does, and report whether it's kept",
  generate,
  id: TASK_ID,
  name: "Lesson picture, end to end",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner sees the picture on a lesson screen, or its description when it's lost",
    reason: "A lost picture leaves its screen with a gray description for good",
    waits: "Drawn and checked in a workflow after the screens are saved",
  },
  score: scorePicture,
  testCases: TEST_CASES,
};
