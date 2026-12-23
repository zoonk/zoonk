import { type GrayImage } from "../gray-image.ts";
import { type Homography, mapPoint } from "./homography.ts";
import { sampleAt } from "./image.ts";
import { type Light } from "./light.ts";
import { PLACES, SPAN, isFrame, isPaper } from "./mark-cells.ts";
import { INNER_CELLS, MARK_CELLS } from "./mark-shape.ts";

const LOOKS_PER_CELL = 3;
const LOOKS = MARK_CELLS * LOOKS_PER_CELL;
const EDGE = 1 / LOOKS_PER_CELL;
/** Not at the very edge, where a bright window behind the card glows over it. */
const LOOK_PLACES = Array.from({ length: LOOKS * LOOKS }, (_, at) => ({
  x: ((at % LOOKS) + 0.5) / LOOKS_PER_CELL,
  y: (Math.floor(at / LOOKS) + 0.5) / LOOKS_PER_CELL,
})).filter(({ x, y }) => Math.min(x, y) > EDGE && Math.max(x, y) < MARK_CELLS - EDGE);

/** Blurs to try, as a share of a cell. */
const BLURS = [0.12, 0.25, 0.4];

/**
 * How far the picture is from what this pattern would look like here, from 0. A card half behind
 * another can show a whole frame that's too short, and read as another card: its cells then end
 * where the pattern's don't.
 */
export function mismatch({
  image,
  light,
  matrix,
  pattern,
}: {
  image: GrayImage;
  light: Light;
  matrix: Homography;
  pattern: Float32Array;
}) {
  const seen = LOOK_PLACES.map(({ x, y }) => {
    const point = mapPoint(matrix, x, y);
    const brightness = sampleAt(image, point.x, point.y);

    return Math.min(Math.max(light.levelAt({ brightness, column: x + 0.5, row: y + 0.5 }), -1), 1);
  });

  return Math.min(
    ...expectedLooks(pattern).map(
      (expected) =>
        seen.reduce((sum, level, at) => sum + Math.abs(level - expected[at]!), 0) / 2 / seen.length,
    ),
  );
}

/** A card looks the same in every frame, so each is drawn once. */
const drawn = new WeakMap<Float32Array, Float64Array[]>();

function expectedLooks(pattern: Float32Array) {
  const looks = drawn.get(pattern) ?? BLURS.map((blur) => drawBlurred(pattern, blur));
  drawn.set(pattern, looks);

  return looks;
}

/** The mark with its frame and some paper around it, blurred, looked at as `mismatch` looks. */
function drawBlurred(pattern: Float32Array, blur: number) {
  const reach = (x: number) =>
    Array.from({ length: SPAN }, (_, at) => {
      const from = at === 0 ? -10 : at - 1;
      const to = at === SPAN - 1 ? 20 : at;

      return edge((to - x) / blur) - edge((from - x) / blur);
    });

  const levels = PLACES.map((at) => {
    if (isPaper(at)) {
      return 1;
    }

    return isFrame(at) ? -1 : pattern[(Math.floor(at / SPAN) - 2) * INNER_CELLS + (at % SPAN) - 2]!;
  });

  return Float64Array.from(LOOK_PLACES, ({ x, y }) => {
    const across = reach(x);
    const down = reach(y);

    return levels.reduce(
      (sum, level, place) => sum + level * across[place % SPAN]! * down[Math.floor(place / SPAN)]!,
      0,
    );
  });
}

/** How much of a blurred edge has passed by here: a close stand-in for the Gaussian integral. */
function edge(at: number) {
  return 1 / (1 + Math.exp(-1.7 * at));
}
