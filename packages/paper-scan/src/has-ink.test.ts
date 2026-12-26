import { describe, expect, it } from "vitest";
import { type GrayImage } from "./gray-image.ts";
import { hasInk } from "./has-ink.ts";

const WIDTH = 800;
const HEIGHT = 160;

/** Paper with a shadow across it and a camera's grain. */
function paper(): GrayImage {
  const data = new Uint8Array(WIDTH * HEIGHT);

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const grain = ((x * 7919 + y * 104_729) % 11) - 5;
      data[y * WIDTH + x] = 215 - Math.round((x / WIDTH) * 90) + grain;
    }
  }

  return { data, height: HEIGHT, width: WIDTH };
}

function draw(image: GrayImage, darker: number, from: number, to: number) {
  for (let x = from; x < to; x++) {
    for (let y = 70; y < 73; y++) {
      const at = y * image.width + x;
      image.data[at] = Math.round(image.data[at]! * (1 - darker));
    }
  }

  return image;
}

describe(hasInk, () => {
  it("calls only a clean box empty, even in a shadow", () => {
    expect(hasInk(paper())).toBe(false);
    expect(hasInk({ ...paper(), data: draw(paper(), 0.6, 0, WIDTH).data })).toBe(true);
  });

  it("sees a short line in faint pencil", () => {
    expect(hasInk(draw(paper(), 0.25, 400, 440))).toBe(true);
  });
});
