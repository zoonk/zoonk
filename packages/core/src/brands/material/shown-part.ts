import { type PictureArea } from "../../library/steps/contract/product-screen-schemas";

/** Less of a window than this is a button with nothing around to find it by. */
const LEAST = 0.3;
/** One less tall than this for its width takes the window's own shape, so most pictures share one. */
const TALL = 1.3;
/** Around so much of it, a frame only cuts its edge. */
const NEARLY_ALL = 0.9;

type Side = { size: number; start: number };

/** Around `middle`, without leaving the picture. */
const toSide = (middle: number, size: number): Side => ({
  size,
  start: Math.min(1 - size, Math.max(0, middle - size / 2)),
});

/** Long enough to hold what's pressed too. */
function hold(part: Side, press: Side | null): { middle: number; size: number } {
  const start = Math.min(part.start, press?.start ?? part.start);
  const end = Math.max(part.start + part.size, press ? press.start + press.size : 0);
  return { middle: (start + end) / 2, size: Math.min(1, end - start) };
}

/**
 * The part of a computer's window a screen shows, with what's pressed on it and something around to
 * find it by. It's never flatter than the window, since a phone would show it as a strip. Null for
 * all of it.
 */
export function toShownPart(
  part: PictureArea | null,
  press: PictureArea | null,
): PictureArea | null {
  if (!part) {
    return null;
  }

  const across = hold(
    { size: part.width, start: part.x },
    press && { size: press.width, start: press.x },
  );

  const down = hold(
    { size: part.height, start: part.y },
    press && { size: press.height, start: press.y },
  );

  const least = Math.max(LEAST, across.size);
  const width = down.size < least * TALL ? Math.max(least, down.size) : least;
  const height = Math.max(width, down.size);
  const [x, y] = [toSide(across.middle, width), toSide(down.middle, height)];

  return width > NEARLY_ALL ? null : { height: y.size, width: x.size, x: x.start, y: y.start };
}
