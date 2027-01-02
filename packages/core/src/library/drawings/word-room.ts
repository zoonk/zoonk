import { type DrawingArea, type DrawingBook, type DrawingShape } from "./drawing-contract";

type TextShape = Extract<DrawingShape, { kind: "text" }>;
type BoxShape = Extract<DrawingShape, { kind: "box" }>;

/** How far capitals rise over their baseline, as a part of the letters' size. */
const RISE = 0.85;
/** Left free on each side, so two words never touch. */
const GAP = 4;
/** Left free besides inside a box, whose edge can be as thick as a stamp's. */
const EDGE = 6;
/** What a word can always have, whatever is beside it. */
const LEAST = 4;

function boxOf({ size, width, x, y }: TextShape): DrawingArea {
  return { height: size, width, x, y: y - size * RISE };
}

const right = ({ width, x }: DrawingArea) => x + width;
const bottom = ({ height, y }: DrawingArea) => y + height;

function holds(outer: DrawingArea, inner: DrawingArea): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    right(outer) >= right(inner) &&
    bottom(outer) >= bottom(inner)
  );
}

function sharesRow(one: DrawingArea, other: DrawingArea): boolean {
  return one.y < bottom(other) && bottom(one) > other.y;
}

/** A bar or a tile with a color of its own, which hides a word that reaches it. */
function isFilled(shape: DrawingShape): shape is BoxShape {
  return shape.kind === "box" && shape.fill !== undefined;
}

/** How wide a word can get where it stands: up to its box, its neighbors or the panel's edge. */
function widthFor(
  shape: TextShape,
  { panel, shapes }: { panel: DrawingArea; shapes: readonly DrawingShape[] },
) {
  const own = boxOf(shape);

  const around = shapes.reduce<DrawingArea>(
    (room, other) =>
      other.kind === "box" && other.width < room.width && holds(other, own) ? other : room,
    panel,
  );

  const beside = shapes.flatMap((other) => {
    const box =
      (other.kind === "text" && other !== shape && boxOf(other)) ||
      (other.kind === "image" && other) ||
      (isFilled(other) && !holds(other, own) && other) ||
      null;

    return box && sharesRow(own, box) ? [box] : [];
  });

  const edge = around === panel ? 0 : EDGE;

  const left = Math.max(
    around.x + edge,
    ...beside.filter((box) => right(box) <= own.x + 1).map((box) => right(box)),
  );

  const end = Math.min(
    right(around) - edge,
    ...beside.filter((box) => box.x >= right(own) - 1).map((box) => box.x),
  );

  const [before, after] = [own.x - left - GAP, end - right(own) - GAP].map((gap) =>
    Math.max(0, gap),
  );

  if (shape.anchor === "middle") {
    return own.width + 2 * Math.min(before ?? 0, after ?? 0);
  }

  return own.width + (shape.anchor === "end" ? (before ?? 0) : (after ?? 0));
}

/** What a word may cross of a shape and still read: a point or two of its side, and the tips of its letters. */
const GRAZES = 2;
const TIPS = 0.25;

/** Where on a picture a word is partly over a filled shape and partly out of it, by the line and the shape. */
function listCrossings({ pictures, shapes }: DrawingBook): { at: string; text: string }[] {
  return pictures.flatMap((picture) => {
    const drawn = picture.shapes.flatMap((index) => shapes[index] ?? []);

    return drawn.flatMap((shape) => {
      if (shape.kind !== "text") {
        return [];
      }

      const own = boxOf(shape);

      return drawn.flatMap((other) => {
        if (!isFilled(other)) {
          return [];
        }

        const tall = Math.min(bottom(own), bottom(other)) - Math.max(own.y, other.y);
        const wide = Math.min(right(own), right(other)) - Math.max(own.x, other.x);
        const isOut = own.x < other.x - GRAZES || right(own) > right(other) + GRAZES;
        const at = [shape.y, other.x, other.y].map((place) => Math.round(place)).join(" ");

        return isOut && wide > GRAZES && tall > own.height * TIPS
          ? [{ at, text: shape.text.trim() }]
          : [];
      });
    });
  });
}

/** The words that run into a shape now, where no word did before they were changed. */
export function findCrossed({ before, now }: { before: DrawingBook; now: DrawingBook }): string[] {
  const crossed = new Set(listCrossings(before).map(({ at }) => at));
  const words = listCrossings(now).flatMap(({ at, text }) => (crossed.has(at) ? [] : [text]));
  return [...new Set(words)].map((text) => `“${text}” runs into the shape beside it`);
}

/** The most letters each word on the drawing has room for, in the tightest of the pictures it's in. */
export function measureRoom(book: DrawingBook): Map<string, number> {
  const panel = { height: book.height, width: book.width, x: 0, y: 0 };
  const room = new Map<string, number>();

  for (const picture of book.pictures) {
    const shapes = picture.shapes.flatMap((index) => book.shapes[index] ?? []);

    for (const shape of shapes) {
      const text = shape.kind === "text" ? shape.text.trim() : "";

      if (shape.kind === "text" && text) {
        const letters = Math.floor(
          (text.length * widthFor(shape, { panel, shapes })) / shape.width,
        );

        room.set(text, Math.min(room.get(text) ?? letters, Math.max(LEAST, letters)));
      }
    }
  }

  return room;
}
