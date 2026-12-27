import { createStepStream } from "@/workflows/_shared/stream-status";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { cropLesson } from "@zoonk/core/library/drawings/crop-lesson";
import {
  type DrawingRun,
  type MadeDrawing,
  type NamedDraft,
  draftDrawing,
  inspectDrawing,
  redraftDrawing,
} from "@zoonk/core/library/drawings/make-drawing";
import {
  type ReadLesson,
  type WritingRun,
  type WrittenWords,
  readLesson,
  repairWords,
  writeWords,
} from "@zoonk/core/library/drawings/make-drawn-lesson";
import {
  listLessonPictures,
  loadDrawnRun,
  saveDrawnLesson,
} from "@zoonk/core/library/drawings/save-drawn-lesson";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { isLessonSavedByRun } from "@zoonk/core/library/generation/lesson-generation-state";
import { getLessonWriteTarget } from "@zoonk/core/library/lessons/lesson-write-target";
import { type LessonStreamStep } from "./lesson-progress-step";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

export type DrawnRun = { readers: { ownerId: string | null; teamId: null }; writing: WritingRun };

/** Null for a lesson that isn't taught on a drawing. */
export async function loadDrawnRunStep(input: WriteInput): Promise<DrawnRun | null> {
  "use step";

  const lesson = await getLessonWriteTarget(input.lessonId);

  const writing =
    lesson &&
    (await loadDrawnRun({
      analytics: toContentAnalytics({ ...input, scope: lesson }),
      lessonId: input.lessonId,
      serviceTier: chooseServiceTier({ wait: input.wait ?? "soon" }),
      workflowRunId: input.workflowRunId,
    }));

  if (!writing) {
    return null;
  }

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: input.lessonId, status: "started", step: "drawPictures" });

  return { readers: { ownerId: lesson.ownerId, teamId: null }, writing };
}

export async function draftDrawingStep(run: DrawingRun): Promise<NamedDraft | null> {
  "use step";
  return draftDrawing(run);
}

export async function redraftDrawingStep(input: {
  draft: MadeDrawing;
  run: DrawingRun;
}): Promise<NamedDraft> {
  "use step";
  return redraftDrawing(input);
}

export async function inspectDrawingStep(draft: NamedDraft): Promise<MadeDrawing> {
  "use step";
  return inspectDrawing(draft);
}

export async function writeWordsStep(input: {
  drawing: MadeDrawing;
  lessonId: string;
  run: WritingRun;
}): Promise<WrittenWords> {
  "use step";

  await using stream = createStepStream<LessonStreamStep>();
  const entityId = input.lessonId;
  await stream.status({ entityId, status: "completed", step: "drawPictures" });
  await stream.status({ entityId, status: "started", step: "writeLesson" });

  return await writeWords(input);
}

export async function repairWordsStep(input: {
  drawing: MadeDrawing;
  run: WritingRun;
  words: WrittenWords;
}): Promise<WrittenWords> {
  "use step";
  return repairWords(input);
}

export async function readLessonStep(input: ReadLesson & { run: WritingRun }): Promise<ReadLesson> {
  "use step";
  return readLesson(input);
}

export async function cropLessonStep(input: {
  before?: DrawingParts | null;
  drawing: MadeDrawing;
  lesson: DrawnLesson;
  run: WritingRun;
}): Promise<DrawingParts | null> {
  "use step";
  return cropLesson(input);
}

export async function listLessonPicturesStep(input: {
  drawing: MadeDrawing;
  lesson: DrawnLesson;
}): Promise<IconNeed[]> {
  "use step";
  return listLessonPictures(input);
}

export async function saveDrawnLessonStep({
  crops,
  drawing,
  input,
  lesson,
  words,
}: {
  drawing: MadeDrawing;
  input: WriteInput;
  lesson: DrawnLesson;
  crops: DrawingParts | null;
  words: WrittenWords;
}): Promise<LessonWriteOutcome> {
  "use step";

  const published = { imageScope: null, isLanguage: false, status: "published" } as const;

  // The runtime runs a step's body again when its result was lost after the body ended.
  if (await isLessonSavedByRun(input)) {
    return { ...published, check: null };
  }

  const check = await saveDrawnLesson({
    crops,
    directGoalId: input.analytics?.goalId,
    drawing,
    lesson,
    lessonId: input.lessonId,
    planGoalId: input.planGoalId,
    words,
    workflowRunId: input.workflowRunId,
  });

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: input.lessonId, status: "completed", step: "writeLesson" });

  return check ? { ...published, check } : { status: "notWritten" };
}
