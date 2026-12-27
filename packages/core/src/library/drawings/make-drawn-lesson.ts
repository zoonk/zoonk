import "server-only";
import { changeProgram, changeWords } from "@zoonk/ai/tasks/drawn-lesson/answer-blocks";
import { type DrawingParts, cropEndings } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { endingOf } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { readDrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/read-drawn-lesson";
import {
  parseDrawnLesson,
  repairDrawnLesson,
  writeDrawnLesson,
} from "@zoonk/ai/tasks/drawn-lesson/write-drawn-lesson";
import { type LibraryProvenance } from "../_utils/library-rows";
import { checkDrawnLesson, statesOf } from "./check-drawn-lesson";
import { toLook, toPart } from "./crop-drawing";
import { type DrawingArea } from "./drawing-contract";
import { findPictures } from "./drawing-pictures";
import { describeDrawing, photographDrawing } from "./drawing-sheet";
import { type DrawnLessonProblems } from "./drawn-lesson-notes";
import { type DrawingRun, type MadeDrawing, inspectDrawing } from "./make-drawing";
import { type PackedDrawing, packDrawing } from "./pack-drawing";
import { type Stage, withStage } from "./page/open-stage";
import {
  type DrawingState,
  type RecordedDrawing,
  lastPicture,
  placeAt,
  recordDrawing,
  stateKey,
} from "./program/record-drawing";
import { SMALL_CARD_WIDTH, onRuler, smallCard } from "./small-drawing";

/** What the run knows about the lesson beyond its brief. */
export type WritingRun = DrawingRun & {
  /** The learner's own pages, when the lesson is built from them. */
  material?: string;
  sources?: string;
  usedSituations?: string[];
};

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
  brief,
  program,
}: {
  answer: unknown;
  brief: { exams?: readonly unknown[]; language: string };
  program: string;
}): Promise<CheckedWords & { drawing: RecordedDrawing | null }> {
  const parsed = parseDrawnLesson(answer);

  if (!parsed.lesson) {
    return { drawing: null, lesson: null, problems: { broken: parsed.problems, weak: [] } };
  }

  const ending = endingOf(brief);
  const { question, questions, written, ...words } = parsed.lesson;
  const endings = { choices: { questions }, endings: { question }, written: { written } };
  // A lesson ends one way, whatever else the answer brought.
  const lesson: DrawnLesson = { ...words, ...endings[ending] };
  const drawing = await recordDrawing(program, statesOf(lesson));

  const { broken, weak } = checkDrawnLesson({
    drawing,
    ending,
    icons: new Set([...LIBRARY_PICTURES, ...Object.keys(drawing.wanted)]),
    language: brief.language,
    lesson,
  });

  return { drawing, lesson, problems: { broken: [...drawing.problems, ...broken], weak } };
}

/** What a step hands on, without the drawing, whose pictures are too many to keep. */
export async function checkWords(input: Parameters<typeof readWords>[0]): Promise<CheckedWords> {
  const { lesson, problems } = await readWords(input);
  return { lesson, problems };
}

async function toWriting({ drawing, run }: { drawing: MadeDrawing; run: WritingRun }) {
  const recorded = await recordDrawing(drawing.program);

  return { ...run, drawing: describeDrawing(drawing.program, recorded), plan: drawing.plan };
}

/** Internal workflow bridge: the lesson's words, on the drawing that was picked. */
export async function writeWords(input: {
  drawing: MadeDrawing;
  run: WritingRun;
}): Promise<WrittenWords> {
  const { provenance, written } = await writeDrawnLesson(await toWriting(input));

  const checked = await checkWords({
    answer: written,
    brief: input.run.brief,
    program: input.drawing.program,
  });

  return { ...checked, answer: written, provenance };
}

function countProblems({ problems: { broken, weak } }: WrittenWords): number {
  return broken.length + weak.length;
}

function isBetter(next: WrittenWords, now: WrittenWords): boolean {
  return next.problems.broken.length === now.problems.broken.length
    ? countProblems(next) <= countProblems(now)
    : next.problems.broken.length < now.problems.broken.length;
}

/** Internal workflow bridge: takes a repair only when it leaves fewer problems. */
export async function repairWords({
  drawing,
  run,
  words,
}: {
  drawing: MadeDrawing;
  run: WritingRun;
  words: WrittenWords;
}): Promise<WrittenWords> {
  const { changes } = await repairDrawnLesson({
    ...(await toWriting({ drawing, run })),
    problems: [...words.problems.broken, ...words.problems.weak],
    written: words.answer,
  });

  const answer = changeWords(words.answer, changes);
  const checked = await checkWords({ answer, brief: run.brief, program: drawing.program });
  const repaired = { ...checked, answer, provenance: words.provenance };

  return isBetter(repaired, words) ? repaired : words;
}

export type ReadLesson = { drawing: MadeDrawing; words: WrittenWords };

async function seeLesson({ drawing, words }: ReadLesson) {
  const recorded = await recordDrawing(drawing.program, words.lesson ? statesOf(words.lesson) : []);

  const { load } = await findPictures(recorded.icons);

  return withStage(load, (stage) =>
    photographDrawing({
      drawing: recorded,
      hasSurprise: drawing.plan.cases.some(({ surprise }) => surprise),
      stage,
    }),
  );
}

/**
 * Internal workflow bridge: the last one to read the lesson. What it corrects goes in when the lesson
 * still plays with it: the words alone when its change to the drawing breaks something.
 */
export async function readLesson({
  drawing,
  run,
  words,
}: ReadLesson & { run: WritingRun }): Promise<ReadLesson> {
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

export type Endings = {
  book: PackedDrawing["book"];
  ids: string[];
  places: number[];
  recorded: RecordedDrawing;
};

async function packEndings({
  lesson,
  program,
  stage,
}: {
  lesson: DrawnLesson;
  program: string;
  stage: Stage;
}): Promise<Endings> {
  const recorded = await recordDrawing(program, statesOf(lesson));
  const { book, placeOf } = await packDrawing({ drawing: recorded, stage });

  return {
    book,
    ids: lesson.cases.map(({ id }) => id),
    places: lesson.cases.map(
      ({ state }) => placeOf.get(stateKey({ ...recorded.start, ...state })) ?? 0,
    ),
    recorded,
  };
}

/** The drawing on each screen that introduces it. Null when none does. */
export async function firstSheet({ book, recorded }: Endings, lesson: DrawnLesson, stage: Stage) {
  return lesson.first.length === 0
    ? null
    : stage.shoot(
        lesson.first.map(({ state }, index) => {
          const picture = placeAt(recorded, state)?.picture ?? null;

          return {
            label: String(index + 1),
            markup: onRuler(picture === null ? "" : (recorded.pictures[picture] ?? ""), book),
          };
        }),
        { columns: 2 },
      );
}

export function rulerSheet({ book, ids, recorded }: Endings, lesson: DrawnLesson, stage: Stage) {
  return stage.shoot(
    lesson.cases.map(({ state }, index) => {
      const place = placeAt(recorded, state);
      const picture = place ? lastPicture(place) : null;

      return {
        label: ids[index],
        markup: onRuler(picture === null ? "" : (recorded.pictures[picture] ?? ""), book),
      };
    }),
    { columns: 2 },
  );
}

export function cardSheet({
  endings: { book, ids, places },
  lesson,
  parts,
  stage,
}: {
  endings: Endings;
  lesson: DrawnLesson;
  parts: DrawingParts["parts"];
  stage: Stage;
}) {
  const whole = { height: book.height, width: book.width, x: 0, y: 0 };

  return stage.shoot(
    lesson.cases.map(({ id, name }, index) => ({
      label: ids[index],
      markup: smallCard({
        book,
        part: toPart({ book, places, said: parts[id] }) ?? whole,
        place: places[index] ?? 0,
        words: lesson.question?.places.find((place) => place.case === id)?.text ?? name,
      }),
    })),
    { columns: 1, width: SMALL_CARD_WIDTH },
  );
}

/**
 * Internal workflow bridge: which part of the drawing shows each ending when it's small. Without
 * `before` it's the first look, on a ruler; with it, somebody sees how those parts came out.
 */
export async function cropLesson({
  before,
  drawing: { program },
  lesson,
  run: { brief: _brief, sources: _sources, usedSituations: _used, ...context },
}: {
  before?: DrawingParts | null;
  drawing: MadeDrawing;
  lesson: DrawnLesson;
  run: WritingRun;
}): Promise<DrawingParts | null> {
  const { icons } = await recordDrawing(program);
  const { load } = await findPictures(icons);

  const { first, ruled, seen } = await withStage(load, async (stage) => {
    const endings = await packEndings({ lesson, program, stage });

    return {
      first: await firstSheet(endings, lesson, stage),
      ruled: await rulerSheet(endings, lesson, stage),
      seen: before && (await cardSheet({ endings, lesson, parts: before.parts, stage })),
    };
  });

  const asked = (lesson.question?.places ?? []).map((place) => place.case);
  const ids = lesson.cases.map(({ id }) => id);

  const crops = await cropEndings({
    ...context,
    asked: asked.length > 0 ? asked : ids,
    ...(before && seen && { before: { crops: before, seen } }),
    first: first && { ruled: first, screens: lesson.first },
    others: asked.length > 0 ? ids.filter((id) => !asked.includes(id)) : [],
    ruled,
  });

  return crops ?? before ?? null;
}

/** The parts that hold on the drawing that goes out, which the reader may have changed since. */
export function toParts({
  crops,
  lesson,
  packed: { book },
  placeOf,
}: {
  crops: DrawingParts | null;
  lesson: DrawnLesson;
  packed: PackedDrawing;
  placeOf: (state: DrawingState) => number | undefined;
}): { looks: (DrawingArea | null)[]; parts: Record<string, DrawingArea> } {
  const places = lesson.cases.flatMap(({ state }) => placeOf(state) ?? []);

  return {
    looks: lesson.first.map(({ state }, index) => {
      const place = placeOf(state);
      const look = place === undefined ? null : toLook({ book, place, said: crops?.looks[index] });
      return look;
    }),
    parts: Object.fromEntries(
      lesson.cases.flatMap(({ id }) => {
        const part = toPart({ book, places, said: crops?.parts[id] });
        return part ? [[id, part]] : [];
      }),
    ),
  };
}
