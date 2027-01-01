import "server-only";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { isJsonObject } from "@zoonk/utils/json";
import { type SavedLessonMap } from "../lessons/lesson-map";
import { type Moment, toShown } from "./book-picture";
import { type Endings, type SmallCopy, cardSheet, firstSheet, rulerSheet } from "./crop-lesson";
import { type DrawingBook } from "./drawing-contract";
import { endPicture } from "./drawing-shapes";
import { type DrawnExplanation, drawnExplanationSchema } from "./drawn-contract";
import { type Stage } from "./page/open-stage";
import { type RecordedDrawing, stateKey } from "./program/record-drawing";

export type LessonPicture = { name: string; png: Buffer };

/** A lesson's screens on its drawing, just made or as they're stored. */
export type LessonOnBook = {
  book: DrawingBook;
  screens: readonly { content: unknown; kind: string }[];
  summary: SavedLessonMap | null;
};

/** The drawing at each moment of one screen, its wrong answers included, with what's said there. */
function momentsOf(drawn: DrawnExplanation, book: DrawingBook): Moment[] {
  const at = (place: number, label: string): Moment => ({
    label,
    picture: book.places[place]?.picture ?? null,
  });

  const endOf = (place: number | undefined, label: string): Moment => ({
    label,
    picture: place === undefined ? null : endPicture(book, place),
  });

  switch (drawn.kind) {
    case "still":
      return [{ ...at(drawn.place, drawn.text), look: drawn.look, marks: drawn.marks }];

    case "try": {
      const { ask, misses, moves, other, press, start, surprise, text = "", works } = drawn;

      const touched = (book.places[start]?.moves ?? [])
        .map(({ id }) => id)
        .filter((id) => !surprise && (!moves || moves.includes(id)));

      // With only the button to press, the drawing stays on the page.
      const after = touched.length > 0 ? { touched: [] } : {};

      return [
        { ...at(start, `${text} ${ask} [${press}]`), ...(touched.length > 0 && { touched }) },
        {
          ...endOf(works.places[0], `${surprise ? "" : "RIGHT: "}${works.word}. ${works.line}`),
          ...after,
        },
        ...misses.map((miss) => ({
          ...endOf(miss.places[0], `WRONG: ${miss.word}. ${miss.line}`),
          ...after,
        })),
        ...(other ? [{ label: `ANYTHING ELSE: ${other.word}. ${other.line}`, picture: null }] : []),
      ];
    }

    case "tool":
    case "uses":
      return [];
    case "watch":
      return [
        { ...at(drawn.start, `${drawn.text} [${drawn.press}]`), marks: drawn.marks },
        { ...endOf(drawn.place, `${drawn.word}. ${drawn.after}`), marks: drawn.afterMarks },
      ];

    default:
      return drawn satisfies never;
  }
}

function drawnOf({ content, kind }: LessonOnBook["screens"][number]): DrawnExplanation | undefined {
  return kind === "explanation" && isJsonObject(content)
    ? drawnExplanationSchema.optional().parse(content.drawn)
    : undefined;
}

function endingsOf({
  book,
  recorded,
  words,
}: {
  book: DrawingBook;
  recorded: RecordedDrawing;
  words: DrawnLesson;
}): Endings {
  const keys = Object.keys(recorded.places);

  return {
    book,
    ids: words.cases.map(({ id }) => id),
    places: words.cases.map(({ state }) => keys.indexOf(stateKey({ ...recorded.start, ...state }))),
    recorded,
  };
}

/** The small copies as the lesson has them: its map has every case, and the last question shares them. */
function copiesOf({ summary }: LessonOnBook, { map }: DrawnLesson): SmallCopy[] {
  const cases = summary?.ideas.flatMap((idea) => idea.cases ?? []) ?? [];

  return map.names.flatMap(({ case: id }, index) => {
    const one = cases[index];
    return one ? [{ id, part: one.part, place: one.place }] : [];
  });
}

function nightSheet({ book, places }: Endings, lesson: DrawnLesson, stage: Stage) {
  return stage.shoot(
    lesson.cases.map(({ name }, index) =>
      toShown(book, { label: name, picture: endPicture(book, places[index] ?? 0) }),
    ),
    { columns: 2, scheme: "dark" },
  );
}

/**
 * What a person sees as they play the lesson, one picture for each screen with a drawing, then what
 * decides its small copies: the cases on a ruler, and as they come out in the last question.
 */
export async function photographLesson({
  lesson,
  recorded,
  stage,
  words,
}: {
  lesson: LessonOnBook;
  recorded: RecordedDrawing;
  stage: Stage;
  words: DrawnLesson;
}): Promise<{ found: string[]; pictures: LessonPicture[] }> {
  const { book, screens } = lesson;
  const endings = endingsOf({ book, recorded, words });

  const played = screens.flatMap((screen, index) => {
    const drawn = drawnOf(screen);
    const moments = drawn ? momentsOf(drawn, book) : [];
    const number = String(index + 1).padStart(2, "0");
    return drawn && moments.length > 0 ? [{ moments, name: `${number}-${drawn.kind}` }] : [];
  });

  const shot = await Promise.all(
    played.map(async ({ moments, name }) => ({
      name,
      png: await stage.shoot(
        moments.map((moment) => toShown(book, moment)),
        { columns: Math.min(2, moments.length) },
      ),
    })),
  );

  const [found, first, ruler, small, night] = await Promise.all([
    stage.hints(
      played.flatMap(({ moments }) =>
        moments.map(({ picture }) => recorded.pictures[picture ?? -1] ?? ""),
      ),
    ),
    firstSheet(endings, words, stage),
    rulerSheet(endings, words, stage),
    cardSheet({ book, copies: copiesOf(lesson, words), lesson: words, stage }),
    nightSheet(endings, words, stage),
  ]);

  return {
    found,
    pictures: [
      ...shot,
      ...(first ? [{ name: "looks-on-a-ruler", png: first }] : []),
      { name: "cases-on-a-ruler", png: ruler },
      { name: "cases-small", png: small },
      { name: "cases-at-night", png: night },
    ],
  };
}
