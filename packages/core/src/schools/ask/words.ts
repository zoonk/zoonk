import { NO_SPACE_SCRIPT, normalizeString } from "@zoonk/utils/string";

const SHORTEST_STEM = 4;
const LONGEST_ENDING = 3;
const MATCH = { ending: 0.6, prefix: 0.9, whole: 1 };
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** The words of a text as they're compared: no case, no accents, no marks. */
export function toWords(text: string): string[] {
  return normalizeString(text.replaceAll("π", " pi "))
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .flatMap((piece) =>
      NO_SPACE_SCRIPT.test(piece)
        ? [...segmenter.segment(piece)].map(({ segment }) => segment)
        : [piece],
    )
    .filter(Boolean);
}

function countShared({ first, second }: { first: string; second: string }): number {
  const length = Math.min(first.length, second.length);
  const difference = Array.from({ length }).findIndex((_, at) => first[at] !== second[at]);
  return difference === -1 ? length : difference;
}

/**
 * How well a typed word is another one, from 0 to 1. Endings change with number and gender ("fração",
 * "frações"), so a long enough start is enough. A word that's done being typed isn't the start of a longer
 * one: "do" isn't "download".
 */
export function matchWord({
  isDone = false,
  typed,
  word,
}: {
  isDone?: boolean;
  typed: string;
  word: string;
}): number {
  if (word === typed) {
    return MATCH.whole;
  }

  if (!isDone && typed.length > 1 && word.startsWith(typed)) {
    return MATCH.prefix;
  }

  const shortest = Math.max(SHORTEST_STEM, Math.max(typed.length, word.length) - LONGEST_ENDING);

  return word.startsWith(typed.slice(0, SHORTEST_STEM)) &&
    countShared({ first: typed, second: word }) >= shortest
    ? MATCH.ending
    : 0;
}
