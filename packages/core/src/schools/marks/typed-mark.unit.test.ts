import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { type Scale } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { readTypedMark } from "./typed-mark";

function findScale(code: string, grade: string): Scale | null {
  const { scales, stages } = findPlace({ code });
  return ruleFor({ grade, rules: scales, stages });
}

describe(readTypedMark, () => {
  it("reads a column pasted from a spreadsheet in Brazil, where an absence is never a zero", () => {
    const scale = findScale("BR", "6");

    const read = ["7,5", " 8.0 ", "", "abs", "0", "10", "7,25"].map((text) =>
      readTypedMark({ scale, text }),
    );

    expect(read).toStrictEqual([
      { is: "mark", value: 7.5 },
      { is: "mark", value: 8 },
      { is: "blank" },
      { is: "blank" },
      { is: "mark", value: 0 },
      { is: "mark", value: 10 },
      { is: "mark", value: 7.3 },
    ]);
  });

  it("doesn't guess at what isn't a mark here", () => {
    const scale = findScale("BR", "6");

    expect(
      ["11", "-1", "B", "7,5,5", "Ana"].map((text) => readTypedMark({ scale, text })),
    ).toStrictEqual([null, null, null, null, null]);
  });

  it("reads a level by the words on the screen", () => {
    const scale = findScale("GB-ENG", "5");

    expect(readTypedMark({ scale, text: "as expected" })).toStrictEqual({
      is: "mark",
      value: "expected",
    });
  });
});
