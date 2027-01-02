import "server-only";
import { changeProgram, changeWords } from "@zoonk/ai/tasks/drawn-lesson/answer-blocks";
import { type LessonEnding, endingOf } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { readDrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/read-drawn-lesson";
import {
  parseDrawnLesson,
  repairDrawnLesson,
  writeDrawnLesson,
} from "@zoonk/ai/tasks/drawn-lesson/write-drawn-lesson";
import { type LibraryProvenance } from "../_utils/library-rows";
import { findCopiedProblems } from "../quality/_utils/copied-problems";
import { checkDrawnLesson } from "./check-drawn-lesson";
import { findPictures } from "./drawing-pictures";
import { describeDrawing, photographDrawing } from "./drawing-sheet";
import { type DrawnLessonProblems, isNearerWhole } from "./drawn-lesson-notes";
import { type LessonRun } from "./lesson-run";
import { type MadeDrawing, inspectDrawing } from "./make-drawing";
import { packDrawing } from "./pack-drawing";
import { withStage } from "./page/open-stage";
import { type RecordedDrawing, recordDrawing } from "./program/record-drawing";
import { recordLesson } from "./program/record-lesson";

export type WrittenWords = {
  /** The answer as it is, for its repair. */
  answer: unknown;
  /** Null while the answer isn't a whole lesson. */
  lesson: DrawnLesson | null;
  problems: DrawnLessonProblems;
  provenance: LibraryProvenance;
};

type CheckedWords = Pick<WrittenWords, "lesson" | "problems">;

/** Reads an answer as a lesson on its drawing, and says what a check by code finds in it. */
export async function readWords({
  answer,
  ending,
  language,
  program,
  stage,
}: {
  answer: unknown;
  ending: LessonEnding;
  language: string;
  program: string;
  stage?: LessonRun["brief"]["stage"];
}): Promise<CheckedWords & { drawing: RecordedDrawing | null }> {
  const parsed = parseDrawnLesson(answer);

  if (!parsed.lesson) {
    return { drawing: null, lesson: null, problems: { broken: parsed.problems, weak: [] } };
  }

  const { question, questions, written, ...words } = parsed.lesson;
  const endings = { choices: { questions }, endings: { question }, written: { written } };
  // A lesson ends one way, whatever else the answer brought.
  const lesson: DrawnLesson = { ...words, ...endings[ending] };
  const drawing = await recordLesson(program, lesson);

  const { broken, weak } = checkDrawnLesson({
    drawing,
    ending,
    icons: new Set([...LIBRARY_PICTURES, ...Object.keys(drawing.wanted)]),
    language,
    lesson,
    stage,
  });

  return { drawing, lesson, problems: { broken: [...drawing.problems, ...broken], weak } };
}

/** What a step hands on, without the drawing, whose pictures are too many to keep. */
export async function checkWords({
  answer,
  brief,
  program,
}: {
  answer: unknown;
  brief: LessonRun["brief"];
  program: string;
}): Promise<CheckedWords> {
  const { lesson, problems } = await readWords({
    answer,
    ending: endingOf(brief),
    language: brief.language,
    program,
    stage: brief.stage,
  });

  const { broken, weak } = problems;
  const copied = findCopiedProblems({ curriculum: brief.curriculum, lesson });
  return { lesson, problems: { broken, weak: [...weak, ...copied] } };
}

async function toWriting({ drawing, run }: { drawing: MadeDrawing; run: LessonRun }) {
  const recorded = await recordDrawing(drawing.program);

  return { ...run, drawing: describeDrawing(drawing.program, recorded), plan: drawing.plan };
}

/** Internal workflow bridge: the lesson's words, on the drawing that was picked. */
export async function writeWords(input: {
  drawing: MadeDrawing;
  run: LessonRun;
}): Promise<WrittenWords> {
  const { provenance, written } = await writeDrawnLesson(await toWriting(input));

  const checked = await checkWords({
    answer: written,
    brief: input.run.brief,
    program: input.drawing.program,
  });

  return { ...checked, answer: written, provenance };
}

/** Internal workflow bridge: takes a repair only when it leaves fewer problems, or adds what was missing and still plays. */
export async function repairWords({
  drawing,
  missing = [],
  run,
  words,
}: {
  drawing: MadeDrawing;
  /** What the lesson still has to teach, which only its reader can tell. */
  missing?: readonly string[];
  run: LessonRun;
  words: WrittenWords;
}): Promise<WrittenWords> {
  // There's nothing to change in an answer that couldn't be read.
  if (words.answer === null) {
    return writeWords({ drawing, run });
  }

  const { changes } = await repairDrawnLesson({
    ...(await toWriting({ drawing, run })),
    problems: [...missing, ...words.problems.broken, ...words.problems.weak],
    written: words.answer,
  });

  const answer = changeWords(words.answer, changes);
  const checked = await checkWords({ answer, brief: run.brief, program: drawing.program });
  const repaired = { ...checked, answer, provenance: words.provenance };

  const isBetter =
    missing.length > 0
      ? repaired.problems.broken.length <= words.problems.broken.length
      : isNearerWhole(repaired.problems, words.problems);

  return isBetter ? repaired : words;
}

export type ReadLesson = { drawing: MadeDrawing; words: WrittenWords };

async function seeLesson({ drawing, words }: ReadLesson) {
  const recorded = words.lesson
    ? await recordLesson(drawing.program, words.lesson)
    : await recordDrawing(drawing.program);

  const { load } = await findPictures(recorded.icons);

  return withStage(load, async (stage) => {
    const { book } = await packDrawing({ drawing: recorded, stage });

    return photographDrawing({
      book,
      drawing: recorded,
      hasSurprise: drawing.plan.cases.some(({ surprise }) => surprise),
      stage,
    });
  });
}

/**
 * Internal workflow bridge: the last one to read the lesson. What it corrects goes in when the lesson
 * still plays with it: the words alone when its change to the drawing breaks something.
 */
export async function readLesson({
  drawing,
  run,
  words,
}: ReadLesson & { run: LessonRun }): Promise<ReadLesson> {
  const { lesson } = words;

  if (!lesson) {
    return { drawing, words };
  }

  const { found, labels, sheet } = await seeLesson({ drawing, words });

  const changes = await readDrawnLesson({
    ...run,
    found: [...drawing.problems.found, ...found],
    labels,
    lesson,
    program: drawing.program,
    sheet,
  });

  const answer = changeWords(lesson, changes.words);

  const redrawn =
    changes.drawing.length > 0
      ? await inspectDrawing({
          ...drawing,
          program: changeProgram(drawing.program, changes.drawing),
        })
      : drawing;

  const isWhole =
    redrawn.problems.broken.length === 0 &&
    redrawn.problems.found.length <= drawing.problems.found.length;

  const { provenance } = words;

  for (const next of isWhole ? [redrawn, drawing] : [drawing]) {
    // oxlint-disable-next-line no-await-in-loop -- The second is tried only when the first fails.
    const checked = await checkWords({ answer, brief: run.brief, program: next.program });
    const corrected = { ...checked, answer, provenance };

    if (corrected.problems.broken.length <= words.problems.broken.length) {
      return { drawing: next, words: corrected };
    }
  }

  return { drawing, words };
}
