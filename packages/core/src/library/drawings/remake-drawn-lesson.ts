import "server-only";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type LessonEnding } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { addLibraryPeople } from "../icons/lesson-icon-library";
import { type AssembledLesson, assembleDrawnLesson, namedPictures } from "./assemble-drawn-lesson";
import { checkDrawing } from "./check-drawing";
import { findPictures } from "./drawing-pictures";
import { type DrawnLessonProblems } from "./drawn-lesson-notes";
import { type LessonOnBook, type LessonPicture, photographLesson } from "./lesson-pictures";
import { readWords } from "./make-drawn-lesson";
import { type Stage, withStage } from "./page/open-stage";
import { type LoadPicture } from "./page/sheet";
import { type RecordedDrawing } from "./program/record-drawing";
import { screenProblems } from "./screen-problems";

export type RemadeProblems = {
  /** It can't go out like this. */
  broken: string[];
  /** What a ruler finds on the drawing, for a person to judge. */
  found: string[];
  /** What would read or look better without it, for a person to judge. */
  weak: string[];
};

export type RemadeLesson = {
  /** Null while something is broken. */
  made: AssembledLesson | null;
  pictures: LessonPicture[];
  problems: RemadeProblems;
};

/** Where on the drawing a program failed, before what's wrong with it. */
const WHERE = /^at \{[^}]*\}(?:, picture \d+ of the film)?: /u;

/** One mistake fails at every place of the drawing, and saying it at the first is enough. */
function onceEach(problems: readonly string[]): string[] {
  return uniqueBy(problems, (problem) => problem.replace(WHERE, ""));
}

function broken(...problems: readonly string[]): RemadeLesson {
  return { made: null, pictures: [], problems: { broken: [...problems], found: [], weak: [] } };
}

type Read =
  | { load: LoadPicture; refused: RemadeLesson }
  | {
      ids: Record<string, string>;
      lesson: DrawnLesson;
      load: LoadPicture;
      problems: DrawnLessonProblems;
      recorded: RecordedDrawing;
      refused: null;
    };

const NO_PICTURES: LoadPicture = () => Promise.resolve(null);

/** All that's known before anything is laid out: what the program draws, its words and its pictures. */
async function readForStage({
  words,
  ...drawn
}: Omit<Parameters<typeof readWords>[0], "answer"> & { words: unknown }): Promise<Read> {
  const { drawing: recorded, lesson, problems } = await readWords({ answer: words, ...drawn });

  if (!lesson || !recorded) {
    return { load: NO_PICTURES, refused: broken(...problems.broken) };
  }

  // Nothing about the words can be true of a drawing that doesn't work.
  if (recorded.problems.length > 0) {
    return { load: NO_PICTURES, refused: broken(...onceEach(recorded.problems)) };
  }

  const names = namedPictures({ lesson, recorded });
  await addLibraryPeople(names);
  const { ids, load } = await findPictures(names);

  const missing = names
    .filter((name) => !ids[name])
    .map((name) => `there's no picture called “${name}”: name one from the library`);

  return {
    ids,
    lesson,
    load,
    problems: { ...problems, broken: [...problems.broken, ...missing] },
    recorded,
    refused: null,
  };
}

async function remakeOn(
  stage: Stage,
  {
    parts,
    program,
    read,
    shows,
  }: { parts: DrawingParts | null; program: string; read: Read; shows?: LessonOnBook | "made" },
): Promise<RemadeLesson> {
  if (read.refused) {
    return read.refused;
  }

  const { ids, lesson, problems, recorded } = read;
  // The words may teach fewer cases than the program draws, so there's no plan to hold it to.
  const cases = recorded.cases.length;
  const checked = await checkDrawing({ cases, drawing: recorded, stage });
  const stopping = [...new Set([...checked.broken, ...problems.broken])];
  const { found } = checked;
  const { weak } = problems;

  if (stopping.length > 0) {
    return { made: null, pictures: [], problems: { broken: stopping, found, weak } };
  }

  const made = await assembleDrawnLesson({ icons: ids, lesson, parts, program, recorded, stage });

  const unfit = screenProblems(made.screens);

  if (unfit.length > 0) {
    return { made: null, pictures: [], problems: { broken: unfit, found, weak } };
  }

  const seen =
    shows &&
    (await photographLesson({
      lesson: shows === "made" ? { ...made, book: made.drawing.book } : shows,
      recorded,
      stage,
      words: lesson,
    }));

  return {
    made,
    pictures: seen?.pictures ?? [],
    problems: { broken: [], found: [...found, ...(seen?.found ?? [])], weak },
  };
}

/**
 * Makes a drawn lesson again from an edited program and edited words, past every check a new one
 * passes. The program is a stranger's here as when a model wrote it: it runs only in its sandbox.
 * No model is called, so a picture the lesson names has to be in the library already, or one of our
 * own people.
 */
export async function remakeDrawnLesson({
  ending,
  language,
  parts,
  program,
  shows,
  words,
}: {
  ending: LessonEnding;
  language: string;
  parts: DrawingParts | null;
  program: string;
  /** Photographs every screen too: of the lesson it makes, or of the one that's stored. */
  shows?: LessonOnBook | "made";
  words: unknown;
}): Promise<RemadeLesson> {
  const reading = readForStage({ ending, language, program, words });

  // The browser takes as long to open as all of that, so neither waits for the other.
  const [, remade] = await Promise.all([
    reading,
    withStage(
      async (name) => (await reading).load(name),
      async (stage) => remakeOn(stage, { parts, program, read: await reading, shows }),
    ),
  ]);

  return remade;
}
