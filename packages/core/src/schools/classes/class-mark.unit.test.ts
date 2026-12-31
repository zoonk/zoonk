import { describe, expect, it } from "vitest";
import { getClassMark } from "./class-mark";
import classMarks from "./class-marks.json" with { type: "json" };

describe(getClassMark, () => {
  it.each(classMarks)("writes $name in its circle as $mark", ({ mark, name }) => {
    expect(getClassMark(name)).toBe(mark);
  });
});
