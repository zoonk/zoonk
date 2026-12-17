import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { STEP, widthsOf } from "./alignment-widths.mts";

describe("the widths a size stands for", () => {
  it("leaves no window between a small phone and a wide screen more than a step from a read", () => {
    const touch = [...widthsOf("phone"), ...widthsOf("tablet"), ...widthsOf("tablet-landscape")];
    const keys = [...widthsOf("laptop"), ...widthsOf("desktop"), ...widthsOf("wide")];

    for (const widths of [touch, keys]) {
      assert.equal(new Set(widths).size, widths.length);

      for (const [index, width] of widths.entries()) {
        assert.ok(index === 0 || width - (widths[index - 1] ?? width) <= STEP, `${width}`);
      }
    }

    assert.deepEqual([touch[0], touch.at(-1)], [320, 1366]);
    assert.deepEqual([keys[0], keys.at(-1)], [1024, 2560]);
  });

  it("reads the two most common laptop widths and the common phones exactly", () => {
    for (const width of [1280, 1366, 1440]) {
      assert.ok(widthsOf("laptop").includes(width), `${width}`);
    }

    for (const width of [360, 375, 390, 412, 430]) {
      assert.ok(widthsOf("phone").includes(width), `${width}`);
    }
  });
});
