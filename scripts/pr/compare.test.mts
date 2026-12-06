import assert from "node:assert/strict";
import sharp from "sharp";
import { describe, it } from "vitest";
import { compareShots } from "./compare.mts";

const SIZE = 10;

async function png({
  height = SIZE,
  ink = "#000",
  mark,
  width = SIZE,
}: { height?: number; ink?: string; mark?: { left: number; top: number }; width?: number } = {}) {
  const base = sharp({ create: { background: "#fff", channels: 4, height, width } });

  const marked = mark
    ? base.composite([
        { input: { create: { background: ink, channels: 4, height: 2, width: 3 } }, ...mark },
      ])
    : base;

  return marked.png().toBuffer();
}

describe("comparing a before shot with its after shot", () => {
  it("finds a pixel that moved 3 levels on one channel", async () => {
    const mark = { left: 4, top: 6 };
    const change = await compareShots(await png({ mark }), await png({ ink: "#000300", mark }));

    assert.deepEqual(change.box, { height: 2, width: 3, x: 4, y: 6 });
  });

  it("measures shots of different shapes against the area either one covers", async () => {
    const long = SIZE * 2;
    const change = await compareShots(await png({ height: long }), await png({ width: long }));

    assert.deepEqual(change, {
      box: { height: long, width: long, x: 0, y: 0 },
      height: long,
      share: 2 / 3,
      width: long,
    });
  });
});
