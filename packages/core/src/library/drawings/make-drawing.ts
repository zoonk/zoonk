import "server-only";
import {
  changeProgram,
  readJson,
  readProgramChanges,
} from "@zoonk/ai/tasks/drawn-lesson/answer-blocks";
import { drawLesson, repairDrawing } from "@zoonk/ai/tasks/drawn-lesson/draw-lesson";
import { type DrawingDraft, readDraft } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { type DrawnLessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnCallContext } from "@zoonk/ai/tasks/drawn-lesson/run-drawn-call";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type DrawingProblems, checkDrawing } from "./check-drawing";
import { findPictures, toPictureNeeds } from "./drawing-pictures";
import { withStage } from "./page/open-stage";
import { recordDrawing } from "./program/record-drawing";

export type DrawingRun = DrawnCallContext & { brief: DrawnLessonBrief };

export type MadeDrawing = DrawingDraft & {
  problems: DrawingProblems;
  provenance: LibraryProvenance;
};

/** Pictures the drawing names, so its workflow draws the ones the library lacks before it's looked at. */
export type NamedDraft = DrawingDraft & { needs: IconNeed[]; provenance: LibraryProvenance };

async function nameDraft(draft: DrawingDraft, provenance: LibraryProvenance): Promise<NamedDraft> {
  const { icons, wanted } = await recordDrawing(draft.program);
  return { ...draft, needs: toPictureNeeds({ names: icons, wanted }), provenance };
}

/** Internal workflow bridge: one drawing of the lesson. Null when the answer holds none. */
export async function draftDrawing(run: DrawingRun): Promise<NamedDraft | null> {
  const { provenance, text } = await drawLesson(run);
  const draft = readDraft(text);
  return draft && nameDraft(draft, provenance);
}

/** Internal workflow bridge: the same drawing with the lines that don't work changed. */
export async function redraftDrawing({
  draft,
  run,
}: {
  draft: MadeDrawing;
  run: DrawingRun;
}): Promise<NamedDraft> {
  const { plan, problems, program, provenance } = draft;

  const { text } = await repairDrawing({
    ...run,
    draft: { plan, program },
    problems: [...problems.broken, ...problems.found],
  });

  const changed = changeProgram(program, readProgramChanges(readJson(text)));
  return nameDraft({ plan, program: changed }, provenance);
}

/** Internal workflow bridge: runs a drawing, lays it out and says what's wrong with it. */
export async function inspectDrawing({
  plan,
  program,
  provenance,
}: DrawingDraft & { provenance: LibraryProvenance }): Promise<MadeDrawing> {
  const drawing = await recordDrawing(program);
  const { load } = await findPictures(drawing.icons);

  const problems = await withStage(load, (stage) =>
    checkDrawing({ cases: plan.cases.length, drawing, stage }),
  );

  return { plan, problems, program, provenance };
}
