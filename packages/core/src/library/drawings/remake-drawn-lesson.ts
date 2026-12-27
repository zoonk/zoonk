import "server-only";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type LessonEnding } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { validateActivity } from "../activities/validate-activity";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type AssembledLesson, assembleDrawnLesson, namedPictures } from "./assemble-drawn-lesson";
import { checkDrawing } from "./check-drawing";
import { findPictures } from "./drawing-pictures";
import { type LessonPicture, photographLesson } from "./lesson-pictures";
import { readWords } from "./make-drawn-lesson";
import { withStage } from "./page/open-stage";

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

type Screen = AssembledLesson["screens"][number];

function unfitIn({ content, kind }: Screen): { message: string; path: string }[] {
  if (kind === "activity") {
    const checked = validateActivity(content);
    return checked.ok ? [] : checked.issues;
  }

  const issues = safeParseStepContent(kind, content).error?.issues ?? [];
  return issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
}

/** A word too long for its place would leave a screen no app can read. */
function screenProblems(screens: readonly Screen[]): string[] {
  return screens.flatMap((screen, index) =>
    unfitIn(screen).map(({ message, path }) => `screen ${String(index + 1)}, ${path}: ${message}`),
  );
}

/** Where on the drawing a program failed, before what's wrong with it. */
const WHERE = /^at \{[^}]*\}(?:, picture \d+ of the film)?: /u;

/** One mistake fails at every place of the drawing, and saying it at the first is enough. */
function onceEach(problems: readonly string[]): string[] {
  return uniqueBy(problems, (problem) => problem.replace(WHERE, ""));
}

function broken(...problems: readonly string[]): RemadeLesson {
  return { made: null, pictures: [], problems: { broken: [...problems], found: [], weak: [] } };
}

/**
 * Makes a drawn lesson again from an edited program and edited words, past every check a new one
 * passes. The program is a stranger's here as when a model wrote it: it runs only in its sandbox.
 * No model is called, so a picture the lesson names has to be in the library already.
 */
export async function remakeDrawnLesson({
  ending,
  language,
  parts,
  program,
  shows = false,
  words,
}: {
  ending: LessonEnding;
  language: string;
  parts: DrawingParts | null;
  program: string;
  /** Photographs every screen too. */
  shows?: boolean;
  words: unknown;
}): Promise<RemadeLesson> {
  const {
    drawing: recorded,
    lesson,
    problems,
  } = await readWords({ answer: words, ending, language, program });

  if (!lesson || !recorded) {
    return broken(...problems.broken);
  }

  // Nothing about the words can be true of a drawing that doesn't work.
  if (recorded.problems.length > 0) {
    return broken(...onceEach(recorded.problems));
  }

  const names = namedPictures({ lesson, recorded });
  const { ids, load } = await findPictures(names);

  const missing = names
    .filter((name) => !ids[name])
    .map((name) => `there's no picture called “${name}”: name one from the library`);

  return withStage(load, async (stage): Promise<RemadeLesson> => {
    // The words may teach fewer cases than the program draws, so there's no plan to hold it to.
    const cases = recorded.cases.length;
    const checked = await checkDrawing({ cases, drawing: recorded, stage });
    const stopping = [...new Set([...checked.broken, ...problems.broken, ...missing])];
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

    const seen = shows ? await photographLesson({ assembled: made, recorded, stage }) : null;

    return {
      made,
      pictures: seen?.pictures ?? [],
      problems: { broken: [], found: [...found, ...(seen?.found ?? [])], weak },
    };
  });
}
