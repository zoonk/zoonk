import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { measureFrames } from "./content-frames.mts";

describe("a page that shows its content and then loses it", () => {
  const steady = [{ at: 600, skeleton: false, words: 80 }];

  it("counts the bars going back to placeholders, though the page itself stays", () => {
    const around = [
      { at: 290, skeleton: true, words: 5 },
      { at: 680, skeleton: false, words: 14 },
      { at: 4800, skeleton: true, words: 2 },
      { at: 7100, skeleton: false, words: 14 },
    ];

    assert.equal(measureFrames({ around, fcp: 290, main: steady }).flashes, 1);
  });

  it("counts nothing when a placeholder fills a place that was empty", () => {
    const around = [
      { at: 290, skeleton: false, words: 14 },
      { at: 3400, skeleton: true, words: 14 },
      { at: 4100, skeleton: false, words: 15 },
    ];

    assert.equal(measureFrames({ around, fcp: 290, main: steady }).flashes, 0);
  });
});
