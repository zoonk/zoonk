import { type DrawingBook } from "./drawing-contract";

/** A taller box is a place on the drawing, where things go, and not a card around a value. */
const TALLEST_CARD = 70;
const WHITE = 250;

type Paintable<TPaint> = { id: string } & (
  | {
      dash?: readonly number[] | undefined;
      fill?: TPaint | undefined;
      height: number;
      kind: "box";
      round?: number | undefined;
      width: number;
    }
  | { kind: "image" | "path" | "text" }
);

type BoxOf<TPaint> = Extract<Paintable<TPaint>, { kind: "box" }>;

type PagePaint<TPaint> = (paint: TPaint | undefined) => boolean;

/** The page's own color by day, which a card on the drawing is filled with. */
export function isPageWhite([red = 0, green = 0, blue = 0, opacity = 0]: readonly number[]) {
  return opacity === 1 && Math.min(red, green, blue) >= WHITE;
}

/** What a move touches: every shape of one thing shares the id before the `/`. */
export function getOwner(id: string): string {
  return id.split("/")[0] ?? id;
}

export function getTouchable({ places }: DrawingBook): ReadonlySet<string> {
  return new Set(places.flatMap(({ moves }) => moves.map(({ id }) => id)));
}

function isDisc<TPaint>({ height, round = 0, width }: BoxOf<TPaint>): boolean {
  return Math.abs(width - height) < 2 && round >= width / 2 - 1;
}

/** Things to drag with nothing of their own to show: a white disc with, at most, arrows on it. */
export function findHandles<TPaint>({
  isPage,
  shapes,
  touchable,
}: {
  isPage: PagePaint<TPaint>;
  shapes: readonly Paintable<TPaint>[];
  touchable: ReadonlySet<string>;
}): ReadonlySet<string> {
  const own = Map.groupBy(
    shapes.filter(({ id }) => touchable.has(getOwner(id))),
    ({ id }) => getOwner(id),
  );

  const handles = [...own].filter(
    ([, parts]) =>
      parts.every((part) => part.kind === "path" || (part.kind === "box" && isDisc(part))) &&
      parts.some((part) => part.kind === "box" && isPage(part.fill)),
  );

  return new Set(handles.map(([id]) => id));
}

type Looked<TPaint> = { isPage: PagePaint<TPaint>; touchable: ReadonlySet<string> };

/** A box as white as the page that can be touched later on: a card around a value, or a place. */
function isTouchedBox<TPaint>(
  shape: Paintable<TPaint>,
  { isPage, touchable }: Looked<TPaint>,
): shape is BoxOf<TPaint> {
  return (
    shape.kind === "box" && !shape.dash && isPage(shape.fill) && touchable.has(getOwner(shape.id))
  );
}

export function isPlace<TPaint>(shape: Paintable<TPaint>, looked: Looked<TPaint>): boolean {
  return isTouchedBox(shape, looked) && shape.height > TALLEST_CARD;
}

/**
 * A drawing where it's only looked at: without its handles, and without the card around a value
 * that's set later on, which stays as plain words, so nobody takes either for something that answers.
 */
export function toPlain<TPaint, TShape extends Paintable<TPaint>>({
  shapes,
  ...looked
}: Looked<TPaint> & { shapes: readonly TShape[] }): TShape[] {
  const handles = findHandles({ ...looked, shapes });

  return shapes.filter(
    (shape) =>
      !handles.has(getOwner(shape.id)) &&
      (!isTouchedBox(shape, looked) || shape.height > TALLEST_CARD),
  );
}
