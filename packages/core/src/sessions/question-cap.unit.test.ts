import { describe, expect, it } from "vitest";
import { takeWholeGroups } from "./question-cap";

function group(name: string, size: number) {
  return Array.from({ length: size }, (_, index) => `${name}${index}`);
}

describe(takeWholeGroups, () => {
  it("passes over a group that doesn't fit and takes a later one that does", () => {
    const mistakes = group("mistake", 6);
    const capsule = group("capsule", 5);
    const set = group("set", 4);

    expect(takeWholeGroups({ groups: [mistakes, capsule, set, group("more", 1)] })).toStrictEqual([
      mistakes,
      set,
    ]);
  });

  it("passes over a first group larger than the cap", () => {
    const small = group("small", 3);

    expect(takeWholeGroups({ groups: [group("long", 11), small] })).toStrictEqual([small]);
  });
});
