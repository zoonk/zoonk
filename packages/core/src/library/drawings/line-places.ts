import "server-only";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";
import { dayColorOf, pageColorOf } from "./drawing-shapes";
import { isPlace } from "./plain-shapes";

/** The line of an empty place in the drawing kit (`Chip`), `muted-foreground` at 40%. */
export const PLACE_LINE = { day: "#64646b66", night: "#8e8e9866" } as const;

const WHITE = 255;
/** A line paler than this on white is a card's, which only shows on a panel. */
const PALEST = 215;

function isPale(book: Pick<DrawingBook, "colors">, stroke: number): boolean {
  const [red, green, blue, opacity] = dayColorOf(book, stroke);
  return WHITE - (WHITE - Math.min(red, green, blue)) * opacity > PALEST;
}

/** A box things go into keeps its white, so right on the page only its line says where it is. */
export function linePlaces({
  colors,
  line,
  shapes,
  touched,
}: {
  colors: DrawingBook["colors"];
  /** Where `PLACE_LINE` is in the colors. */
  line: number;
  shapes: readonly DrawingShape[];
  touched: ReadonlySet<string>;
}): DrawingShape[] {
  const looked = { isPage: pageColorOf({ colors }), touchable: touched };

  return shapes.map((shape) =>
    shape.kind === "box" &&
    shape.stroke !== undefined &&
    isPlace(shape, looked) &&
    isPale({ colors }, shape.stroke)
      ? { ...shape, stroke: line }
      : shape,
  );
}
