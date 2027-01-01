import { describe, expect, it } from "vitest";
import { type Pixels } from "./fit-ring";
import { isPhoto } from "./is-photo";

type Area = { bottom: number; grain: number; left: number; right: number; top: number };

const [WIDTH, HEIGHT] = [360, 480];
const COLORS = 200;

/** A white page with areas on it. One with grain is full of colors, as what a camera sees. */
function draw(areas: Area[]): Pixels {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(255);

  for (const { bottom, grain, left, right, top } of areas) {
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        data.set([(x * grain) % COLORS, (y * grain) % COLORS, 90], (y * WIDTH + x) * 4);
      }
    }
  }

  return { data, height: HEIGHT, width: WIDTH };
}

const product = { bottom: 400, grain: 1, left: 90, right: 270, top: 60 };

const line = (top: number) =>
  Array.from({ length: 12 }, (_, index) => ({
    bottom: top + 10,
    grain: 0,
    left: 20 + index * 16,
    right: 30 + index * 16,
    top,
  }));

describe(isPhoto, () => {
  it.each([
    ["a product on a white page", [product], true],
    ["a photo that fills it", [{ bottom: HEIGHT, grain: 1, left: 0, right: WIDTH, top: 0 }], true],
    [
      "a screen with a photo in it",
      [{ ...product, bottom: 220 }, ...[240, 260, 300, 320, 360, 380].flatMap((top) => line(top))],
      false,
    ],
    [
      "a screen that is one dark panel",
      [{ bottom: HEIGHT, grain: 0, left: 0, right: 100, top: 0 }],
      false,
    ],
  ])("knows %s", (_what, areas, isTaken) => {
    expect(isPhoto(draw(areas))).toBe(isTaken);
  });
});
