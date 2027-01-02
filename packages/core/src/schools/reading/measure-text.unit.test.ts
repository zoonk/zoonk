import { describe, expect, it } from "vitest";
import { measureText } from "./measure-text";
import { ENGLISH_TEXTS } from "./texts/en";
import { PORTUGUESE_TEXTS } from "./texts/pt";

const TEXTS = [
  ...ENGLISH_TEXTS.map((text) => ({ ...text, language: "en" })),
  ...PORTUGUESE_TEXTS.map((text) => ({ ...text, language: "pt" })),
];

/** What a listener may write as a digit, so a child who read it well would seem to have missed it. */
const NUMBER =
  /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|hundred|second|third|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|cem|segund[ao]|terceir[ao])\b/iu;

/** The syllables a one-word sentence was counted with. */
function countSyllables(language: "en" | "pt", word: string) {
  const [sentence, each, less] =
    language === "en" ? ([0.39, 11.8, 15.59] as const) : ([0.36, 10.4, 18] as const);

  const { level } = measureText({ language, text: `${word}.` }) ?? { level: 0 };
  return Math.round((level + less - sentence) / each);
}

describe(measureText, () => {
  it.each([
    ["en", 1, "dog cheese likes pushed bees moved"],
    ["en", 2, "water apple little wanted table boxes summer"],
    ["en", 3, "octopus every orchestra"],
    ["pt", 1, "pai mão céu pães"],
    ["pt", 2, "água dia rio quero saiu língua leão"],
    ["pt", 3, "história viagem coruja países ruído silêncio"],
    ["pt", 4, "auditório"],
  ] as const)("counts syllables in %s: %i", (language, count, words) => {
    const counted = words.split(" ").map((word) => `${word} ${countSyllables(language, word)}`);

    expect(counted).toStrictEqual(words.split(" ").map((word) => `${word} ${count}`));
  });

  it("has nothing to say where no formula was published", () => {
    expect(measureText({ language: "ja", text: "犬が走る。" })).toBeNull();
  });

  it("finds texts for each year from second to sixth, in each language", () => {
    for (const language of ["en", "pt"]) {
      const levels = TEXTS.filter((text) => text.language === language).map(
        (text) => measureText(text)?.level ?? Number.NaN,
      );

      for (const year of [2, 3, 4, 5, 6]) {
        const fits = levels.filter((level) => level > year - 4 && level <= year + 1);

        expect({ enough: fits.length >= 3, language, year }).toStrictEqual({
          enough: true,
          language,
          year,
        });
      }

      expect(Math.max(...levels)).toBeLessThan(7.5);
    }
  });

  it.each(TEXTS)("$key has no number a listener would write otherwise", ({ text }) => {
    expect(NUMBER.exec(text)?.[0]).toBeUndefined();
  });
});
