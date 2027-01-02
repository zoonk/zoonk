import { describe, expect, it } from "vitest";
import { findLongSentences } from "./reading-level";

function words(count: number): string {
  return Array.from({ length: count }, () => "word").join(" ");
}

describe(findLongSentences, () => {
  it("counts a formula as one word, whichever delimiters it has", () => {
    const letters = "a + b + c + d + e + f + g + h + i + j + k + l + m + n + o + p + q + r + s + t";
    const text = String.raw`Solve \(${letters}\) or \[${letters}\] or $${letters}$ for the sum of every letter here.`;

    expect(findLongSentences({ language: "en", text })).toStrictEqual([]);
  });

  it("holds each language to its own sentence length, quoted language aside", () => {
    expect(findLongSentences({ language: "en", text: `${words(30)}.` })).toStrictEqual([]);
    expect(findLongSentences({ language: "en", text: `${words(31)}.` })).toHaveLength(1);
    expect(findLongSentences({ language: "pt", text: `${words(33)}.` })).toStrictEqual([]);
    expect(findLongSentences({ language: "de-AT", text: `${words(27)}.` })).toHaveLength(1);

    expect(
      findLongSentences({ language: "en", text: `${words(10)} “${words(30)}” ${words(5)}.` }),
    ).toStrictEqual([]);

    expect(findLongSentences({ language: "ja", text: `${"あ".repeat(81)}。` })).toHaveLength(1);
  });

  it("sends back a sentence a child would lose, that a teen reads", () => {
    const text = `${words(20)}.`;

    expect(findLongSentences({ language: "pt", stage: "children", text })).toHaveLength(1);
    expect(findLongSentences({ language: "pt", stage: "youngTeens", text })).toStrictEqual([]);
  });
});
