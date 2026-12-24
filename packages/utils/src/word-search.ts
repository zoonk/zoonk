import { normalizeString } from "./string";

const NOT_IN_WORDS = /[^\p{L}\p{M}\p{N}]+/u;

/** Written with no space between words, so a word can start anywhere. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

function toWords(text: string): string[] {
  return normalizeString(text)
    .split(NOT_IN_WORDS)
    .filter((word) => word !== "");
}

function holds(word: string, typed: string): boolean {
  return word.startsWith(typed) || (NO_SPACES.test(typed) && word.includes(typed));
}

/**
 * The rows whose name has every typed word as the start of one of its own, without minding capitals or accents.
 * Names that start with what was typed come first, and the rest keep their order.
 */
export function searchByWords<Row>(
  rows: readonly Row[],
  { search, toText }: { search: string; toText: (row: Row) => string },
): Row[] {
  const [first = "", ...others] = toWords(search);
  const typed = [first, ...others];

  const found = rows
    .map((row) => ({ row, words: toWords(toText(row)) }))
    .filter(({ words }) => typed.every((part) => words.some((word) => holds(word, part))));

  const { false: later = [], true: sooner = [] } = Object.groupBy(found, ({ words }) =>
    words[0]?.startsWith(first) ? "true" : "false",
  );

  return [...sooner, ...later].map(({ row }) => row);
}
