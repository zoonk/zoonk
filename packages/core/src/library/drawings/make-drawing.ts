import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  changeProgram,
  readJson,
  readProgramChanges,
} from "@zoonk/ai/tasks/drawn-lesson/answer-blocks";
import { drawLesson, repairDrawing } from "@zoonk/ai/tasks/drawn-lesson/draw-lesson";
import { type DrawingDraft, readDraft } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { type DrawnLessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { lookAgain, pickDrawing, repairEdit } from "@zoonk/ai/tasks/drawn-lesson/edit-drawing";
import { type DrawnCallContext } from "@zoonk/ai/tasks/drawn-lesson/run-drawn-call";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type DrawingProblems, checkDrawing } from "./check-drawing";
import { findPictures, toPictureNeeds } from "./drawing-pictures";
import { photographDrawing } from "./drawing-sheet";
import { withStage } from "./page/open-stage";
import { type RecordedDrawing, recordDrawing } from "./program/record-drawing";

/** The bar every new drawing hangs beside: drawings people loved, from other lessons. */
const LOVED = join(process.cwd(), "../../packages/core/src/library/drawings/loved.png");

export type DrawingRun = DrawnCallContext & { brief: DrawnLessonBrief };

export type MadeDrawing = DrawingDraft & {
  problems: DrawingProblems;
  provenance: LibraryProvenance;
};

/** Pictures the drawing names, so its workflow draws the ones the library lacks before it's looked at. */
export type NamedDraft = DrawingDraft & { needs: IconNeed[]; provenance: LibraryProvenance };

function hasSurprise({ plan }: DrawingDraft): boolean {
  return plan.cases.some(({ surprise }) => surprise);
}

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

async function photograph(drafts: readonly MadeDrawing[]) {
  const recorded = await Promise.all(drafts.map(({ program }) => recordDrawing(program)));
  const { load } = await findPictures(recorded.flatMap(({ icons }) => icons));

  return withStage(load, (stage) =>
    Promise.all(
      drafts.map(async (draft, index) => {
        const drawing = recorded[index];

        if (!drawing) {
          throw new Error("A drawing wasn't recorded");
        }

        const { found, labels, sheet } = await photographDrawing({
          drawing,
          hasSurprise: hasSurprise(draft),
          stage,
        });

        return {
          found: [...draft.problems.found, ...found],
          labels,
          program: draft.program,
          sheet,
        };
      }),
    ),
  );
}

export type EditedDrawing = {
  /** The one that was picked, as it was drawn. */
  before: MadeDrawing;
  edited: NamedDraft;
};

/** Internal workflow bridge: one editor says what each drawing shows, picks one and fixes it. */
export async function editDrawings({
  drafts,
  run,
}: {
  drafts: readonly MadeDrawing[];
  run: DrawingRun;
}): Promise<EditedDrawing> {
  const [drawings, loved] = await Promise.all([photograph(drafts), readFile(LOVED)]);
  const { best, changes } = await pickDrawing({ ...run, drawings, loved });
  const before = drafts[best] ?? drafts[0];

  if (!before) {
    throw new Error("There's no drawing to pick");
  }

  const { plan, program, provenance } = before;

  return {
    before,
    edited: await nameDraft({ plan, program: changeProgram(program, changes) }, provenance),
  };
}

/** Internal workflow bridge: a second look at the drawing that was picked. */
export async function lookAtDrawing({
  drawing,
  run,
}: {
  drawing: MadeDrawing;
  run: DrawingRun;
}): Promise<EditedDrawing> {
  const [seen] = await photograph([drawing]);

  if (!seen) {
    throw new Error("The drawing wasn't photographed");
  }

  const { changes } = await lookAgain({ ...run, drawing: seen });
  const { plan, program, provenance } = drawing;

  return {
    before: drawing,
    edited: await nameDraft({ plan, program: changeProgram(program, changes) }, provenance),
  };
}

/** Internal workflow bridge: solves what the editor's changes broke. */
export async function repairEditedDrawing({
  edited,
  run,
}: {
  edited: MadeDrawing;
  run: DrawingRun;
}): Promise<NamedDraft> {
  const { plan, problems, program, provenance } = edited;

  const { changes } = await repairEdit({
    ...run,
    problems: [...problems.broken, ...problems.found],
    program,
  });

  return nameDraft({ plan, program: changeProgram(program, changes) }, provenance);
}

function keepsPlaces(before: RecordedDrawing, after: RecordedDrawing): boolean {
  return Object.keys(before.places).every((key) => key in after.places);
}

function countProblems({ problems: { broken, found } }: MadeDrawing): number {
  return broken.length + found.length;
}

/**
 * Internal workflow bridge: whether an edit leaves the drawing whole, with every place the lesson is
 * written on and nothing new for a ruler to find.
 */
export async function isGoodEdit({
  before,
  edited,
}: {
  before: MadeDrawing;
  edited: MadeDrawing;
}): Promise<boolean> {
  if (edited.problems.broken.length > 0 || countProblems(edited) > countProblems(before)) {
    return false;
  }

  const [old, next] = await Promise.all([
    recordDrawing(before.program),
    recordDrawing(edited.program),
  ]);

  return keepsPlaces(old, next);
}
