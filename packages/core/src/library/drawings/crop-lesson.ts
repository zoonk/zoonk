import "server-only";
import { type DrawingParts, cropEndings } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { pictureMarkup } from "./book-picture";
import { statesOf } from "./check-drawn-lesson";
import { toLook, toPart } from "./crop-drawing";
import { type DrawingArea, type DrawingBook } from "./drawing-contract";
import { findPictures } from "./drawing-pictures";
import { type LessonRun } from "./lesson-run";
import { type MadeDrawing } from "./make-drawing";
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

export type Endings = {
  book: PackedDrawing["book"];
  ids: string[];
  places: number[];
  recorded: RecordedDrawing;
};

/** The part of the drawing that shows a case when it's small. */
export type SmallCopy = { id: string; part: DrawingArea; place: number };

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
            markup: onRuler(picture === null ? "" : pictureMarkup({ book, picture }), book),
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
        markup: onRuler(picture === null ? "" : pictureMarkup({ book, picture }), book),
      };
    }),
    { columns: 2 },
  );
}

/** Each case small, with the words that go beside it in the last question. */
export function cardSheet({
  book,
  copies,
  lesson,
  stage,
}: {
  book: DrawingBook;
  copies: readonly SmallCopy[];
  lesson: DrawnLesson;
  stage: Stage;
}) {
  return stage.shoot(
    copies.map(({ id, part, place }) => ({
      label: id,
      markup: smallCard({
        book,
        part,
        place,
        words:
          lesson.question?.places.find((one) => one.case === id)?.text ??
          lesson.cases.find((one) => one.id === id)?.name ??
          "",
      }),
    })),
    { columns: 1, width: SMALL_CARD_WIDTH },
  );
}

/** The copies the parts somebody gave would make. */
function toCopies({ book, ids, places }: Endings, parts: DrawingParts["parts"]): SmallCopy[] {
  const whole = { height: book.height, width: book.width, x: 0, y: 0 };

  return ids.map((id, index) => ({
    id,
    part: toPart({ book, places, said: parts[id] }) ?? whole,
    place: places[index] ?? 0,
  }));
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
  run: LessonRun;
}): Promise<DrawingParts | null> {
  const { icons } = await recordDrawing(program);
  const { load } = await findPictures(icons);

  const { first, ruled, seen } = await withStage(load, async (stage) => {
    const endings = await packEndings({ lesson, program, stage });

    return {
      first: await firstSheet(endings, lesson, stage),
      ruled: await rulerSheet(endings, lesson, stage),
      seen:
        before &&
        (await cardSheet({
          book: endings.book,
          copies: toCopies(endings, before.parts),
          lesson,
          stage,
        })),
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
