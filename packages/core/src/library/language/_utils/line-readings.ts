import { segmentWords, wordSeparator } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { normalizeWordKey } from "../../../player/contracts/build-word-bank-options";
import { type RomanizedLine, alignLine } from "./tile-romanizations";
import { LATIN_READING, lineReadingKey, readingKey } from "./word-reading";

/** `manyRead`: the words and phrases said more than one way, as a lesson's cards mark them. */
type Spellings = { language: string; manyRead: readonly string[] };

type Card = { readingIpa?: string | null; romanization?: string | null; word: string };

/**
 * The cards whose romanization tells their reading from another of the same spelling, `known` ones
 * already saved included.
 */
export function listMarkedWords({
  cards,
  known = [],
  language,
}: {
  cards: readonly Card[];
  known?: readonly { readingKey: string; word: string }[];
  language: string;
}): string[] {
  const written = cards.map(({ readingIpa, romanization = null, word }) => ({
    readingKey: readingKey({ language, readingIpa, romanization }),
    word,
  }));

  return [...known, ...written]
    .filter((card) => card.readingKey.startsWith(LATIN_READING))
    .map(({ word }) => word);
}

/** Hebrew and Arabic join "and" to the next word as one letter: "ומה שלומך" holds "מה שלומך". */
function isWordOrJoined({ part, word }: { part: string | undefined; word: string }): boolean {
  return part === word || part?.slice(1) === word;
}

function holdsWord({ language, line, word }: { language: string; line: string; word: string }) {
  const keyOf = (text: string) => normalizeWordKey({ language, word: text });

  // Where nothing separates words, a dictionary may cut the line and the word apart differently.
  if (!wordSeparator(line)) {
    return keyOf(line).includes(keyOf(word));
  }

  const parts = segmentWords(line).map((part) => keyOf(part));
  const [first = "", ...rest] = segmentWords(word).map((part) => keyOf(part));

  return parts.some(
    (part, index) =>
      isWordOrJoined({ part, word: first }) &&
      rest.every((next, offset) => parts[index + offset + 1] === next),
  );
}

/** Empty for a line every lesson reads the same way. */
export function getLineReadingKey({
  language,
  line,
  manyRead,
  romanization,
}: RomanizedLine & Spellings): string {
  return romanization && manyRead.some((word) => holdsWord({ language, line, word }))
    ? lineReadingKey(romanization)
    : "";
}

export type ReadTile = { readingKey: string; romanization: string; word: string };

/** The lines' tiles that are part of a word with more than one reading, as each line reads them. */
export function listReadTiles({
  language,
  lines,
  manyRead,
}: Spellings & { lines: readonly RomanizedLine[] }): ReadTile[] {
  const keyOf = (word: string) => normalizeWordKey({ language, word });
  const parts = new Set(manyRead.flatMap((word) => segmentWords(word)).map((word) => keyOf(word)));

  const tiles = lines
    .flatMap((line) => alignLine(line) ?? [])
    .filter(([word]) => parts.has(keyOf(word)))
    .map(([word, romanization]) => ({
      readingKey: lineReadingKey(romanization),
      romanization,
      word,
    }))
    .filter((tile) => tile.readingKey);

  return uniqueBy(tiles, (tile) => `${keyOf(tile.word)}:${tile.readingKey}`);
}
