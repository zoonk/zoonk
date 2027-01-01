import { describe, expect, it } from "vitest";
import { listFolds } from "./code-folds";

describe(listFolds, () => {
  it("keeps a step's lines and what's around them, and folds the rest of a long file", () => {
    const marked = [
      { from: 1, to: 1 },
      { from: 20, to: 24 },
    ];

    expect(listFolds({ count: 55, marked })).toStrictEqual([
      { from: 5, to: 16 },
      { from: 28, to: 55 },
    ]);
  });

  it("folds nothing of a short file, of one about all of it, or to hide a line or two", () => {
    expect(listFolds({ count: 18, marked: [{ from: 1, to: 1 }] })).toStrictEqual([]);
    expect(listFolds({ count: 55, marked: [] })).toStrictEqual([]);
    expect(listFolds({ count: 30, marked: [{ from: 6, to: 25 }] })).toStrictEqual([]);
  });
});
