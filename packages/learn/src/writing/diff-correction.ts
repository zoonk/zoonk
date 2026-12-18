import { alignAnswerWords } from "@zoonk/core/player/contracts/align-answer-words";
import { type AnswerDiffPart } from "../_components/answer-diff-parts";
import { narrowUnspaced } from "../_utils/narrow-unspaced";

const PUNCTUATION = /^[\p{P}\p{S}]$/u;

function toWords(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}

function toCharacters(text: string): string[] {
  return Array.from(text.matchAll(/./gsu), ([character]) => character);
}

/** How many characters of punctuation two words share at one end, so a fix doesn't mark a period it kept. */
function sharedPunctuation(first: readonly string[], second: readonly string[]): number {
  const longest = Math.min(first.length, second.length) - 1;

  const end = first.findIndex(
    (character, index) =>
      index >= longest || character !== second[index] || !PUNCTUATION.test(character),
  );

  return Math.max(0, end);
}

function toChange(wrong: string, right: string): AnswerDiffPart[] {
  const from = toCharacters(wrong);
  const to = toCharacters(right);
  const lead = sharedPunctuation(from, to);
  const trail = sharedPunctuation(from.slice(lead).toReversed(), to.slice(lead).toReversed());

  return [
    { kind: "same", text: from.slice(0, lead).join("") },
    { kind: "wrong", text: from.slice(lead, from.length - trail).join("") },
    { kind: "right", text: to.slice(lead, to.length - trail).join("") },
    { kind: "same", text: from.slice(from.length - trail).join("") },
  ];
}

/**
 * A language correction word by word: what stays, what was wrong, what belongs there. Unlike a
 * lesson answer's diff it keeps case and punctuation, which are often the whole correction.
 */
export function diffCorrection({
  correction,
  quote,
}: {
  correction: string;
  quote: string;
}): AnswerDiffPart[] {
  const aligned = alignAnswerWords({
    expected: toWords(correction),
    normalize: (word) => word,
    placed: toWords(quote),
  });

  const runs = aligned.reduce<{ changed: boolean; right: string[]; wrong: string[] }[]>(
    (found, { kind, text }) => {
      const changed = kind !== "same";
      const last = found.at(-1);
      const run = last?.changed === changed ? last : { changed, right: [], wrong: [] };
      const rest = run === last ? found.slice(0, -1) : found;

      return [
        ...rest,
        {
          changed,
          right: kind === "wrong" ? run.right : [...run.right, text],
          wrong: kind === "right" ? run.wrong : [...run.wrong, text],
        },
      ];
    },
    [],
  );

  const parts = runs
    .flatMap(({ changed, right, wrong }, index): AnswerDiffPart[] => [
      ...(index > 0 ? [{ kind: "same" as const, text: " " }] : []),
      ...(changed
        ? toChange(wrong.join(" "), right.join(" "))
        : [{ kind: "same" as const, text: right.join(" ") }]),
    ])
    .filter(({ text }) => text);

  return narrowUnspaced(parts);
}
