import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type DrawingBook, drawingBookSchema } from "../../../library/drawings/drawing-contract";
import { drawingOfScreens } from "../../../library/drawings/drawing-of-screens";
import {
  type DrawnExplanation,
  drawnBoardSchema,
  drawnExplanationSchema,
} from "../../../library/drawings/drawn-contract";

type Moment = { isOver: boolean; place: number };

function momentsOf(drawn: DrawnExplanation): Moment[] {
  switch (drawn.kind) {
    case "still":
      return [{ isOver: false, place: drawn.place }];
    case "try":
      return [
        { isOver: false, place: drawn.start },
        ...drawn.works.places.slice(0, 1).map((place) => ({ isOver: true, place })),
      ];
    case "watch":
      return [
        { isOver: false, place: drawn.start },
        { isOver: true, place: drawn.place },
      ];
    case "tool":
    case "uses":
      return [];
    default:
      return drawn satisfies never;
  }
}

function readMoments(content: unknown): Moment[] {
  if (!isJsonObject(content)) {
    return [];
  }

  const told = drawnExplanationSchema.safeParse(content.drawn);

  if (told.success) {
    return momentsOf(told.data);
  }

  const board = drawnBoardSchema.safeParse(isJsonObject(content.fields) && content.fields.drawn);

  return board.success ? board.data.endings.map(({ place }) => ({ isOver: true, place })) : [];
}

function wordsAt({ pictures, places, shapes }: DrawingBook, { isOver, place: at }: Moment) {
  const place = places[at];
  const last = isOver ? place?.film.at(-1)?.picture : undefined;
  const picture = last ?? place?.picture;

  return (pictures[picture ?? -1]?.shapes ?? []).flatMap((index) => {
    const shape = shapes[index];
    return shape?.kind === "text" ? [shape.text.trim()] : [];
  });
}

/**
 * What's written on each screen's drawing as it opens and once it's over, which its words don't always say. Only
 * where the lesson itself brings somebody: a thing dragged from day 1 to 100 would say every number there is.
 */
export async function readShownWords(
  db: TransactionClient,
  lessons: readonly { steps: readonly { content: unknown }[] }[],
): Promise<(content: unknown) => string[]> {
  const ids = lessons.flatMap(({ steps }) => drawingOfScreens(steps) ?? []);

  const drawings =
    ids.length > 0
      ? await db.query.lessonDrawings.findMany({
          columns: { book: true, id: true },
          where: { id: { in: ids } },
        })
      : [];

  const books = new Map(drawings.map(({ book, id }) => [id, drawingBookSchema.parse(book)]));

  return (content) => {
    const book = books.get(drawingOfScreens([{ content }]) ?? "");
    const words = book ? readMoments(content).flatMap((moment) => wordsAt(book, moment)) : [];
    return words.length > 0 ? [[...new Set(words)].join(" · ")] : [];
  };
}
