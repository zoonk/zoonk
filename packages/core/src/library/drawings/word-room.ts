import { type DrawingArea, type DrawingBook, type DrawingShape } from "./drawing-contract";

type TextShape = Extract<DrawingShape, { kind: "text" }>;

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
