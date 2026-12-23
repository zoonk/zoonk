/** Everything is in millimeters from the top left of the paper. */
export type DrawnShape =
  | { ink: Ink; kind: "fill"; path: string }
  | { ink: Ink; kind: "line"; path: string; width: number }
  /**
   * `x` and `y` are the middle of the text, `size` is the height of a capital letter, and `turn` is
   * in degrees clockwise.
   */
  | { ink: Ink; kind: "text"; size: number; text: string; turn: number; x: number; y: number };

/** Gray must stay gray when printed: the reader counts on it being fainter than a pencil. */
type Ink = "black" | "gray";

export type Drawing = { height: number; shapes: DrawnShape[]; width: number };

export function rectanglePath({
  height,
  width,
  x,
  y,
}: {
  height: number;
  width: number;
  x: number;
  y: number;
}) {
  return `M${trim(x)} ${trim(y)}h${trim(width)}v${trim(height)}h${trim(-width)}z`;
}

export function circlePath({ radius, x, y }: { radius: number; x: number; y: number }) {
  const size = trim(radius);
  const across = trim(2 * radius);

  return `M${trim(x - radius)} ${trim(y)}a${size} ${size} 0 1 0 ${across} 0a${size} ${size} 0 1 0 -${across} 0z`;
}

export function trim(value: number) {
  return Number(value.toFixed(3));
}
