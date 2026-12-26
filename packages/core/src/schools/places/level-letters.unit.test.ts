import { describe, expect, it } from "vitest";
import { listLetters, toLetterKey } from "./level-letters";

const toScale = (words: string[]) => ({
  key: "habits",
  kind: "levels" as const,
  levels: words.map((word, index) => ({ key: `${index}`, label: { en: word }, value: index })),
});

describe(listLetters, () => {
  /** Two levels under one letter would tell a family the wrong one. */
  it.each([
    [
      ["Unsatisfactory", "Needs improvement", "Satisfactory", "Excellent"],
      ["U", "N", "S", "E"],
    ],
    [
      ["Not there yet", "nearly there", "Can do it"],
      ["No", "Ne", "C"],
    ],
    [
      ["Good", "Good enough", "Great"],
      ["Good", "Good e", "Gr"],
    ],
    [
      ["1", "2", "10"],
      ["1", "2", "10"],
    ],
    [
      ["N", "S", "E"],
      ["N", "S", "E"],
    ],
    [
      ["ótimo", "Bom"],
      ["Ó", "B"],
    ],
  ])("gives each of %j a letter of its own", (words, letters) => {
    const found = listLetters({ language: "en", scale: toScale(words) });

    expect(found.map(({ letter }) => letter).toReversed()).toStrictEqual(letters);
  });
});

describe(toLetterKey, () => {
  it("explains letters worked out from words, and none a school typed itself", () => {
    expect(toLetterKey([toScale(["Sometimes", "Always"])], "en")).toStrictEqual([
      { code: "A", label: "Always" },
      { code: "S", label: "Sometimes" },
    ]);

    expect(toLetterKey([toScale(["N", "S"]), null], "en")).toStrictEqual([]);
  });
});
