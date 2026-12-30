import { describe, expect, it } from "vitest";
import { type Pixels, fitRing } from "./fit-ring";

type Box = { bottom: number; left: number; right: number; shade: number; top: number };

/** A phone's screen in white, with these boxes drawn on it in order. */
function draw(boxes: Box[]): Pixels {
  const [width, height] = [360, 780];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);

  for (const { bottom, left, right, shade, top } of boxes) {
    for (let y = top; y < bottom; y += 1) {
      data.fill(shade, (y * width + left) * 4, (y * width + right) * 4);
    }
  }

  return { data, height, width };
}

const press = (pixels: Pixels, x: number, y: number) => {
  const ring = fitRing({ pixels, point: { x: x / pixels.width, y: y / pixels.height } });

  return (
    ring && {
      bottom: Math.round((ring.y + ring.height) * pixels.height),
      left: Math.round(ring.x * pixels.width),
      right: Math.round((ring.x + ring.width) * pixels.width),
      top: Math.round(ring.y * pixels.height),
    }
  );
};

const BUTTON = { bottom: 740, left: 20, right: 340, shade: 20, top: 700 };

const screen = draw([
  // Two rows, each an icon, its words and a number far to the right.
  { bottom: 172, left: 20, right: 32, shade: 60, top: 160 },
  { bottom: 172, left: 44, right: 150, shade: 60, top: 160 },
  { bottom: 172, left: 300, right: 340, shade: 60, top: 160 },
  { bottom: 187, left: 20, right: 340, shade: 230, top: 186 },
  { bottom: 212, left: 20, right: 150, shade: 60, top: 200 },
  BUTTON,
  { bottom: 726, left: 150, right: 210, shade: 255, top: 714 },
]);

describe(fitRing, () => {
  it.each([
    [
      "a button, wherever on it someone presses",
      60,
      720,
      { bottom: 745, left: 15, right: 345, top: 695 },
    ],
    ["a button by its words", 180, 720, { bottom: 745, left: 15, right: 345, top: 695 }],
    [
      "a row by its icon and words, not the row under it",
      100,
      166,
      { bottom: 179, left: 15, right: 155, top: 153 },
    ],
    [
      "the row right over the line someone pressed",
      100,
      186,
      { bottom: 179, left: 15, right: 155, top: 153 },
    ],
  ])("rings %s", (_what, x, y, ring) => {
    expect(press(screen, x, y)).toStrictEqual(ring);
  });

  it("finds nothing where nothing stands out", () => {
    expect(press(screen, 180, 450)).toBeNull();
  });
});
