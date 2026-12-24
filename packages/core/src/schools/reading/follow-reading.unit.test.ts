import { describe, expect, it } from "vitest";
import { followReading, listTextWords } from "./follow-reading";
import { ENGLISH_TEXTS } from "./texts/en";
import { PORTUGUESE_TEXTS } from "./texts/pt";

const RIVER =
  "The river was low that summer. Nina walked across on the stones and counted them as she went. A frog sat on the last one, and it was not going to move.";

/** Each piece as it's heard, one after the other. Answers how far they got and the words to say again. */
function readIn(pieces: readonly string[], { language = "en", text = RIVER } = {}) {
  const words = listTextWords(text);

  const { at, missed } = pieces.reduce<{ at: number; missed: number[] }>(
    (place, heard) => followReading({ at: place.at, heard, language, missed: place.missed, words }),
    { at: 0, missed: [] },
  );

  return { at, missed: missed.map((index) => words[index]?.text), of: words.length };
}

describe(followReading, () => {
  it("follows someone who reads it all, in pieces cut anywhere", () => {
    const pieces = [
      "the river was",
      "low that summer nina walked across",
      "on the stones and counted them as she went",
      "a frog sat on the last one and it was not going to move",
    ];

    expect(readIn(pieces)).toStrictEqual({ at: 32, missed: [], of: 32 });
  });

  it("asks for a word read as another, and for one left out", () => {
    expect(readIn(["the river was low that summer nina walked a cross on stones"])).toMatchObject({
      at: 12,
      missed: ["across", "the"],
    });
  });

  it("counts a word they went back for", () => {
    const first = readIn([
      "the river was low that summer nina walked across on the stones and county them",
    ]);

    expect(first.missed).toStrictEqual(["counted"]);

    const again = readIn([
      "the river was low that summer nina walked across on the stones and county them",
      "counted them as she went",
    ]);

    expect(again).toMatchObject({ at: 18, missed: [] });
  });

  it("isn't moved on by a cough, by talk that isn't the text, or by a line read twice", () => {
    expect(readIn(["the river was low", "", "um can i stop now please"])).toMatchObject({ at: 4 });

    expect(readIn(["the river was low", "the river was low that summer"])).toMatchObject({
      at: 6,
      missed: [],
    });
  });

  it("never jumps over a part nobody read, however alike two lines are", () => {
    expect(readIn(["the river was low", "it was not going to move"]).at).toBeLessThan(18);
  });

  it("doesn't mind where the listener puts its capitals, commas and apostrophes", () => {
    const text = "“You can’t catch me!” said the well-known fox.";
    const heard = "You cant catch me said the well known fox";

    expect(readIn([heard], { text }).at).toBe(8);
  });

  it.each([
    ...ENGLISH_TEXTS.map((one) => ({ ...one, language: "en" })),
    ...PORTUGUESE_TEXTS.map((one) => ({ ...one, language: "pt" })),
  ])("reads $key to the end with nothing to say again", ({ language, text }) => {
    const spoken = listTextWords(text).map((word) =>
      word.text.toLowerCase().replaceAll(/[^\p{L}\p{M}'’-]/gu, ""),
    );

    const pieces = Array.from({ length: Math.ceil(spoken.length / 7) }, (_, index) =>
      spoken.slice(index * 7, index * 7 + 7).join(" "),
    );

    expect(readIn(pieces, { language, text })).toStrictEqual({
      at: spoken.length,
      missed: [],
      of: spoken.length,
    });
  });
});
