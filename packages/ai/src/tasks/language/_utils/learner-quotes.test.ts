import { describe, expect, it } from "vitest";
import { checkLearnerQuotes } from "./learner-quotes";

const TURNS = [
  { speaker: "character" as const, text: "Ciao! Che cosa facevi da piccolo?" },
  { speaker: "learner" as const, text: "Quando ero piccolo, io" },
  { speaker: "character" as const, text: "Mm." },
  { speaker: "learner" as const, text: "non avevo un computer. Io scriveva codici in lettera." },
  { speaker: "character" as const, text: "Davvero? E giocavi fuori?" },
  { speaker: "learner" as const, text: "Si, io giocava a calcio." },
];

function review({
  corrections = [],
  pronunciation = [],
  strength = null,
}: {
  corrections?: { occurrences: { better: string; said: string }[]; why: string }[];
  pronunciation?: { heard: string }[];
  strength?: string | null;
}) {
  return checkLearnerQuotes({ review: { corrections, pronunciation, strength }, turns: TURNS });
}

describe(checkLearnerQuotes, () => {
  it("drops quotes the learner never said and the corrections they leave empty", () => {
    const checked = review({
      corrections: [
        {
          occurrences: [
            { better: "io scrivevo", said: "io scriveva" },
            { better: "io giocavo", said: "io giocava" },
            { better: "io leggevo", said: "io leggeva" },
          ],
          why: "-avo",
        },
        { occurrences: [{ better: "in Italia", said: "a Italia" }], why: "in" },
      ],
      pronunciation: [{ heard: "lettera" }, { heard: "lettere" }],
    });

    expect(checked.corrections).toStrictEqual([
      {
        occurrences: [
          { better: "io scrivevo", line: 4, said: "Io scriveva" },
          { better: "io giocavo", line: 6, said: "io giocava" },
        ],
        why: "-avo",
      },
    ]);

    expect(checked.pronunciation).toStrictEqual([{ heard: "lettera" }]);
  });

  it("finds a sentence speech recognition split over two lines", () => {
    expect(review({ strength: "quando ero piccolo io non avevo un computer" }).strength).toBe(
      "Quando ero piccolo, io non avevo un computer",
    );
  });

  it("finds a quote whose apostrophes differ from what the learner typed", () => {
    const checked = checkLearnerQuotes({
      review: {
        corrections: [
          {
            occurrences: [{ better: "L'anno scorso sono andato", said: "L'anno scorso ho andato" }],
            why: "essere",
          },
        ],
        pronunciation: [],
        strength: null,
      },
      turns: [{ speaker: "learner", text: "L’anno scorso ho andato a Roma." }],
    });

    expect(checked.corrections[0]?.occurrences[0]?.said).toBe("L’anno scorso ho andato");
  });

  it("never matches inside a longer word", () => {
    expect(review({ strength: "ero picco" }).strength).toBeNull();
  });
});
