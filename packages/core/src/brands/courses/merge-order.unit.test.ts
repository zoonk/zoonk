import { describe, expect, it } from "vitest";
import { mergeOrder } from "./merge-order";

function merge(mine: string, theirs: string, keeps: "mine" | "theirs" = "mine") {
  const [base, is, now] = ["abc", mine, theirs].map((list) => list.split(""));

  const { isConflict, order } = mergeOrder({
    base: base ?? [],
    keeps,
    mine: is ?? [],
    theirs: now ?? [],
  });

  return `${order.join("")}${isConflict ? "!" : ""}`;
}

describe(mergeOrder, () => {
  it.each([
    ["abcd", "bac", "bacd"],
    ["dabc", "bac", "dbac"],
    ["ac", "cba", "ca"],
    ["cab", "abxc", "cabx"],
    ["cab", "ab", "ab"],
    ["bac", "bac", "bac"],
    ["axbc", "abyc", "axbyc"],
    ["", "abcd", "d"],
  ])(
    "follows whoever moved something and keeps what each added: %s and %s",
    (mine, theirs, both) => {
      expect(merge(mine, theirs)).toBe(both);
    },
  );

  it("says so once both moved the same things, and keeps the order it's told to", () => {
    expect(merge("bacd", "cab")).toBe("bacd!");
    expect(merge("bacd", "cab", "theirs")).toBe("cdab!");
  });
});
