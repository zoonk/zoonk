import { clamp } from "@zoonk/utils/clamp";
import { type ActivityContentFor } from "../../activity-templates";
import { evaluateOrNull } from "../../templates/_utils/template-helpers";
import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, type GuideInput, look, pick } from "../guide-turns";

type Fields = ActivityContentFor<"guessReveal">["fields"];

/** How far off the smaller and the larger answers are, by the scale the guess is made on. */
const SMALL_LARGE = { linear: { large: 2, small: 0.4 }, log: { large: 10, small: 0.1 } } as const;
const DIGITS = 2;
const SHOWN_DIGITS = 3;

function round(value: number): number {
  return Number(value.toPrecision(DIGITS));
}

function truthOf({ truth }: Fields): number | null {
  return truth.kind === "cited" ? truth.value : evaluateOrNull(truth.expression);
}

function workings({ truth }: Fields, format: GuideInput<"guessReveal">["format"]): GuideBlock[] {
  if (truth.kind !== "computed") {
    return [];
  }

  const lines = truth.workings.map(({ expression, label }) => ({
    label,
    value: evaluateOrNull(expression),
  }));

  return [
    {
      facts: lines.flatMap(({ label, value }, index) =>
        value === null
          ? []
          : [
              {
                label,
                state: index === lines.length - 1 ? ("now" as const) : ("plain" as const),
                value: format(Number(value.toPrecision(SHOWN_DIGITS))),
              },
            ],
      ),
      kind: "facts",
    },
  ];
}

export const guessRevealGuide: GuideBuilder<"guessReveal"> = ({ content, format }) => {
  const { check, fields } = content;
  const { comparison, max, min, scale, takeaway, unit } = fields;
  const explanation = "explanation" in check ? check.explanation : null;
  const truth = truthOf(fields);
  const shown = workings(fields, format);

  if (truth === null) {
    return { turns: [] };
  }

  const right = round(truth);

  const { large, small } = SMALL_LARGE[scale];

  const guesses = [small, large]
    .map((times) => round(clamp(truth * times, min, max)))
    .filter((guess) => guess !== right);

  return {
    turns: [
      {
        ask: "question" in check ? check.question : content.prompt,
        id: "guess",
        move: pick(
          [...guesses, right]
            .toSorted((first, second) => first - second)
            .map((guess) => ({
              id: String(guess),
              isCorrect: guess === right,
              line: guess === right ? (comparison ?? explanation) : null,
              scene: guess === right ? shown : null,
              text: format(guess, unit),
            })),
        ),
        scene: [],
        tell: null,
      },
      look("ending", takeaway, shown),
    ],
  };
};
