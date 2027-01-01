import { describe, expect, it } from "vitest";
import { readWritingLength } from "./writing-length";

const zeroUpTo7 = { zeroing: [{ kinds: ["tooFewLines"], maxLines: 7 }] };

describe(readWritingLength, () => {
  it.each([
    {
      expected: { max: 30, min: 20, unit: "lines" },
      facts: { grading: zeroUpTo7, lines: 30, minLines: 20 },
      name: "the notice's own minimum before the fewest lines that escape a zero",
    },
    {
      expected: { max: null, min: 8, unit: "lines" },
      facts: { grading: zeroUpTo7, lines: null },
      name: "one line past the most that earns a zero",
    },
    {
      expected: { max: null, min: 250, unit: "words" },
      facts: { lines: null, minWords: 250 },
      name: "words where the exam counts them",
    },
    {
      expected: { max: 30, min: 8, unit: "lines" },
      facts: { grading: zeroUpTo7, lines: 30, minLines: 40 },
      name: "no minimum past the maximum",
    },
    {
      expected: { max: 30, min: 8, unit: "lines" },
      facts: { grading: zeroUpTo7, lines: 30, minLines: 3 },
      name: "no minimum that would still earn a zero",
    },
    { expected: null, facts: { lines: null }, name: "nothing the notice doesn't say" },
  ])("reads $name", ({ expected, facts }) => {
    expect(readWritingLength(facts)).toStrictEqual(expected);
  });
});
