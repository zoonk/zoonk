import "server-only";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { endingOfLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import {
  type DrawnLesson,
  drawnLessonSchema,
} from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type DrawnCallContext } from "@zoonk/ai/tasks/drawn-lesson/run-drawn-call";
import { translateDrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/translate-drawn-lesson";
import { type LibraryProvenance } from "../_utils/library-rows";
import { statesOf } from "./check-drawn-lesson";
import { type DrawingBook } from "./drawing-contract";
import { listDrawingWords } from "./drawing-words";
import { listEveryLine, sayAt } from "./drawn-lines";
import { recordDrawing } from "./program/record-drawing";
import { remakeDrawnLesson } from "./remake-drawn-lesson";
import { findCrossed, measureRoom } from "./word-room";

/** A lesson that's already written, on the drawing another language of it keeps. */
export type LessonToTranslate = {
  book: DrawingBook;
  parts: DrawingParts | null;
  program: string;
  words: DrawnLesson;
};

export type TranslatedWords = {
  lesson: DrawnLesson | null;
  /** What it says on the drawing, in the order it was asked, for the next try to start from. */
  onDrawing: string[];
  /** What a ruler and the lesson's own checks found. */
  problems: string[];
  provenance: LibraryProvenance;
};

/**
 * One try at saying a drawn lesson in another language. Its program stays the same: each word on the drawing is said in
 * the room it has there. What doesn't fit goes back with `before`.
 */
export async function translateWords({
  before,
  context,
  houseWords,
  language,
  lost,
  source: { book, parts, program, words },
}: {
  before?: TranslatedWords;
  context: DrawnCallContext;
  houseWords?: Parameters<typeof translateDrawnLesson>[0]["houseWords"];
  language: string;
  /** Rules the translation before this one left out. */
  lost: readonly string[];
  source: LessonToTranslate;
}): Promise<TranslatedWords> {
  const lines = listEveryLine(words);
  const labels = listDrawingWords(await recordDrawing(program, statesOf(words)));
  const room = measureRoom(book);

  const drawing = labels.map((label) => {
    const text = words.drawn?.[label] ?? label;
    return { most: room.get(text), text };
  });

  const { data, provenance } = await translateDrawnLesson({
    ...context,
    before: before?.onDrawing,
    drawing,
    houseWords,
    language,
    lines: lines.map(({ text }) => text),
    lost,
    problems: before?.problems,
  });

  const said = structuredClone(words);
  lines.forEach(({ at }, index) => sayAt(said, { at, text: data.lines[index] ?? "" }));

  const answer = drawnLessonSchema.safeParse({
    ...said,
    drawn: Object.fromEntries(labels.map((label, index) => [label, data.drawing[index] ?? ""])),
  });

  if (!answer.success) {
    const problems = answer.error.issues.map(
      ({ path }) => `nothing was said for ${path.join(".")}`,
    );

    return { lesson: null, onDrawing: data.drawing, problems, provenance };
  }

  const { made, problems } = await remakeDrawnLesson({
    ending: endingOfLesson(words),
    language,
    parts,
    program,
    words: answer.data,
  });

  return {
    lesson: problems.broken.length > 0 ? null : answer.data,
    onDrawing: data.drawing,
    problems: [
      ...problems.broken,
      ...problems.found,
      ...(made ? findCrossed({ before: book, now: made.drawing.book }) : []),
    ],
    provenance,
  };
}
