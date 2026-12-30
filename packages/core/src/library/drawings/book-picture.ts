import "server-only";
import { type DrawingArea, type DrawingBook } from "./drawing-contract";
import { plainShapesOf, shapesOf } from "./drawing-shapes";
import { type Shown } from "./page/sheet";
import { shapeMarkup } from "./shape-markup";

const RING = { gap: 5, round: 8 } as const;
const LOOK_ROUND = 14;
const SPILL = 8;
const PANEL_ROOM = 12;

/** A moment of a lesson on its drawing. Without `touched`, the learner only looks at it. */
export type Moment = {
  label: string;
  /** The part the screen is about. */
  look?: DrawingArea | undefined;
  /** In the book's `pictures`. Null for one that's only words. */
  picture: number | null;
  touched?: readonly string[] | undefined;
};

function ringsMarkup({ book, picture, touched }: PictureOf): string {
  const spots = book.pictures[picture]?.spots.filter(({ id }) => touched?.includes(id)) ?? [];

  return spots
    .map(
      ({ height, round, width, x, y }) =>
        `<rect x="${String(x - RING.gap)}" y="${String(y - RING.gap)}" width="${String(width + RING.gap * 2)}" height="${String(height + RING.gap * 2)}" rx="${String((round || RING.round) + RING.gap)}" style="fill:none;stroke:var(--viz-accent);stroke-width:3"/>`,
    )
    .join("");
}

/** Fades what the screen isn't about. */
function fadeMarkup({ height, width, x, y }: DrawingArea): string {
  const place = Object.entries({ height, left: x, top: y, width }).map(
    ([side, size]) => `${side}:${String(size)}px`,
  );

  return `<div style="position:absolute;border-radius:${String(LOOK_ROUND)}px;box-shadow:0 0 0 999px color-mix(in oklab,var(--background) 80%,transparent);${place.join(";")}"></div>`;
}

type PictureOf = Pick<Moment, "look" | "touched"> & { book: DrawingBook; picture: number };

/** A picture as every app shows it: right on the page to look at, and on a panel to touch. */
export function pictureMarkup(shown: PictureOf): string {
  const { book, look, picture, touched } = shown;
  const shapes = touched ? shapesOf(book, picture) : plainShapesOf(book, picture);
  const drawn = shapes.map((shape) => shapeMarkup(shape, book)).join("");
  const svg = `<svg style="display:block;overflow:visible" width="${String(book.width)}" height="${String(book.height)}" viewBox="0 0 ${String(book.width)} ${String(book.height)}">${drawn}${ringsMarkup(shown)}</svg>`;

  return touched
    ? `<div class="bg-muted/50 rounded-2xl" style="margin:-${String(PANEL_ROOM)}px;padding:${String(PANEL_ROOM)}px">${svg}</div>`
    : `<div style="clip-path:inset(-${String(SPILL)}px);position:relative">${svg}${look ? fadeMarkup(look) : ""}</div>`;
}

export function toShown(book: DrawingBook, { label, picture, ...how }: Moment): Shown {
  return { label, markup: picture === null ? "" : pictureMarkup({ ...how, book, picture }) };
}
