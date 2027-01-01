import "server-only";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { loadLessonWritingInputs } from "../lessons/_utils/lesson-writing-inputs";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { assembleDrawnLesson, namedPictures, screenPictures } from "./assemble-drawn-lesson";
import { findPictures, toPictureNeeds } from "./drawing-pictures";
import { type MadeDrawing } from "./make-drawing";
import { type WrittenWords } from "./make-drawn-lesson";
import { withStage } from "./page/open-stage";
import { recordDrawing } from "./program/record-drawing";
import { recordLesson } from "./program/record-lesson";
import { type LessonToSave, saveLessonScreens } from "./save-lesson-screens";
import { screenProblems } from "./screen-problems";

/** Internal workflow bridge: every picture the lesson names, for its run to draw what's missing. */
export async function listLessonPictures({
  drawing: { program },
  lesson,
}: {
  drawing: MadeDrawing;
  lesson: DrawnLesson;
}): Promise<IconNeed[]> {
  const { icons, wanted } = await recordDrawing(program);
  return toPictureNeeds({ names: [...icons, ...screenPictures(lesson)], wanted });
}

/** Internal workflow bridge: packs the drawing and saves the lesson. Null when its claim was lost. */
export async function saveDrawnLesson({
  crops,
  drawing: { program, provenance },
  lesson,
  words,
  ...saved
}: LessonToSave & {
  crops: DrawingParts | null;
  drawing: Pick<MadeDrawing, "program" | "provenance">;
  lesson: DrawnLesson;
  words: Pick<WrittenWords, "provenance">;
}): Promise<LessonCheckPlan | null> {
  const [state, recorded] = await Promise.all([
    loadLessonWritingInputs(saved),
    recordLesson(program, lesson),
  ]);

  if (state.status !== "ready") {
    return null;
  }

  const { ids: icons, load } = await findPictures(namedPictures({ lesson, recorded }));

  const { drawing, screens, summary } = await withStage(load, (stage) =>
    assembleDrawnLesson({ icons, lesson, parts: crops, program, recorded, stage }),
  );

  const unfit = screenProblems(screens);

  if (unfit.length > 0) {
    throw new Error(`A drawn lesson has screens no app can read: ${unfit.join("; ")}`);
  }

  return saveLessonScreens({
    ...saved,
    drawing: { ...drawing, provenance },
    inputs: state.inputs,
    provenance: words.provenance,
    screens,
    summary,
    words: lesson,
  });
}
