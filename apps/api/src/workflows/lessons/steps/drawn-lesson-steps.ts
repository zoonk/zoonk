import { createStepStream } from "@/workflows/_shared/stream-status";
import { type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { cropLesson } from "@zoonk/core/library/drawings/crop-lesson";
import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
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
  type WrittenWords,
  readLesson,
  repairWords,
  writeWords,
} from "@zoonk/core/library/drawings/make-drawn-lesson";
import {
  listLessonPictures,
  saveDrawnLesson,
} from "@zoonk/core/library/drawings/save-drawn-lesson";
import { type LessonStreamStep } from "./lesson-progress-step";
import { publishBriefedLesson, reportWriting } from "./publish-briefed-lesson";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

export async function startDrawingStep(lessonId: string): Promise<void> {
  "use step";

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: lessonId, status: "started", step: "drawPictures" });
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
  run: LessonRun;
}): Promise<WrittenWords> {
  "use step";

  await reportWriting(input.lessonId);
  return writeWords(input);
}

export async function repairWordsStep(input: {
  drawing: MadeDrawing;
  missing?: string[];
  run: LessonRun;
  words: WrittenWords;
}): Promise<WrittenWords> {
  "use step";
  return repairWords(input);
}

export async function readLessonStep(input: ReadLesson & { run: LessonRun }): Promise<ReadLesson> {
  "use step";
  return readLesson(input);
}

export async function cropLessonStep(input: {
  before?: DrawingParts | null;
  drawing: MadeDrawing;
  lesson: DrawnLesson;
  run: LessonRun;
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
  verdicts,
  words,
}: {
  drawing: MadeDrawing;
  input: WriteInput;
  lesson: DrawnLesson;
  verdicts?: PartVerdict[];
  crops: DrawingParts | null;
  words: WrittenWords;
}): Promise<LessonWriteOutcome> {
  "use step";

  return publishBriefedLesson({
    input,
    published: { imageScope: null },
    save: (saved) => saveDrawnLesson({ ...saved, crops, drawing, lesson, words }),
    verdicts,
  });
}
