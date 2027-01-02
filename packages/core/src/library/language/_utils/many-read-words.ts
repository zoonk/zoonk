import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { segmentWords } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { normalizeWordKey } from "../../../player/contracts/build-word-bank-options";
import { type RomanizedLine, alignLine } from "./tile-romanizations";
import { LATIN_READING, lineReadingKey, readingKey } from "./word-reading";

/**
 * The words and phrases lessons teach with more than one reading, told apart by romanization: Hebrew
 * "מה שלומך?" is "ma shlomkha?" to a man and "ma shlomekh?" to a woman. Any lesson's card marks the
 * spelling for every lesson, `cards` included: the ones of a lesson being written.
 */
export async function findManyReadWords({
  cards = [],
  targetLanguage,
  tx = db,
}: {
  cards?: readonly { readingIpa?: string | null; romanization?: string | null; word: string }[];
  targetLanguage: string;
  tx?: TransactionClient;
}): Promise<string[]> {
  const marked = cards.filter(({ readingIpa, romanization = null }) =>
    readingKey({ language: targetLanguage, readingIpa, romanization }).startsWith(LATIN_READING),
  );

  const rows = await tx.query.words.findMany({
    columns: { word: true },
    where: { lessonWords: true, readingKey: { like: `${LATIN_READING}%` }, targetLanguage },
  });

  return [...new Set([...rows, ...marked].map(({ word }) => word))];
}

type Spellings = { language: string; manyRead: readonly string[] };

/** Empty for a line every lesson reads the same way. */
export function getLineReadingKey({
  language,
  line,
  manyRead,
  romanization,
}: RomanizedLine & Spellings): string {
  const text = normalizeWordKey({ language, word: line });

  return romanization &&
    manyRead.some((word) => text.includes(normalizeWordKey({ language, word })))
    ? lineReadingKey(romanization)
    : "";
}

/** The key of one line, for a caller that holds no others. */
export async function findLineReadingKey({
  language,
  ...line
}: RomanizedLine & { language: string }): Promise<string> {
  const manyRead = await findManyReadWords({ targetLanguage: language });
  return getLineReadingKey({ ...line, language, manyRead });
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
