import "server-only";
import { randomUUID } from "node:crypto";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type SavedLessonMap } from "../lessons/lesson-map";
import { toParts } from "./make-drawn-lesson";
import { packDrawing } from "./pack-drawing";
import { type Stage } from "./page/open-stage";
import { type RecordedDrawing, stateKey } from "./program/record-drawing";
import { type DrawingToSave } from "./save-drawing";
import { type DrawnScreenToSave, toDrawnMap, toDrawnScreens } from "./to-drawn-screens";

/** The pictures a lesson's screens and map name, beside the ones on its drawing. */
export function screenPictures({ ideas, opening, question, uses }: DrawnLesson): string[] {
  return [
    ...ideas.map(({ icon }) => icon),
    ...opening.picture.map(({ icon }) => icon),
    ...uses.rows.map(({ icon }) => icon),
    ...(question?.put ?? []).map(({ shows }) => shows.icon),
  ];
}

/** Every picture the lesson shows, on its drawing or beside it. */
export function namedPictures({
  lesson,
  recorded,
}: {
  lesson: DrawnLesson;
  recorded: RecordedDrawing;
}): string[] {
  return [...new Set([...recorded.icons, ...screenPictures(lesson)])];
}

export type AssembledLesson = {
  drawing: Omit<DrawingToSave, "provenance">;
  screens: DrawnScreenToSave[];
  summary: SavedLessonMap;
};

/** A drawing and the words on it, which passed their checks, as the rows a lesson saves. */
export async function assembleDrawnLesson({
  icons,
  lesson,
  parts,
  program,
  recorded,
  stage,
}: {
  /** The pictures that exist, by name. */
  icons: Readonly<Record<string, string>>;
  lesson: DrawnLesson;
  parts: DrawingParts | null;
  program: string;
  recorded: RecordedDrawing;
  stage: Stage;
}): Promise<AssembledLesson> {
  const packed = await packDrawing({ drawing: recorded, stage });
  const id = randomUUID();

  const made = {
    drawing: recorded,
    drawingId: id,
    lesson,
    packed,
    ...toParts({
      crops: parts,
      lesson,
      packed,
      placeOf: (at) => packed.placeOf.get(stateKey({ ...recorded.start, ...at })),
    }),
  };

  return {
    drawing: { book: packed.book, icons, id, parts, program, words: lesson },
    screens: toDrawnScreens(made),
    summary: toDrawnMap({ ...made, iconIds: icons }),
  };
}
