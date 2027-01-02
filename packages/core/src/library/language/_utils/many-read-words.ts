import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { segmentWords } from "@zoonk/utils/string";
import { getLineReadingKey, listMarkedWords, listReadTiles } from "./line-readings";
import { type RomanizedLine } from "./tile-romanizations";
import { LATIN_READING } from "./word-reading";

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
  cards?: Parameters<typeof listMarkedWords>[0]["cards"];
  targetLanguage: string;
  tx?: TransactionClient;
}): Promise<string[]> {
  const rows = await tx.query.words.findMany({
    columns: { word: true },
    where: { lessonWords: true, readingKey: { like: `${LATIN_READING}%` }, targetLanguage },
  });

  return [
    ...new Set([
      ...rows.map((row) => row.word),
      ...listMarkedWords({ cards, language: targetLanguage }),
    ]),
  ];
}

/** The key of one text a clip says: a line, or a word practiced on its own. */
export async function findTextReadingKey({
  language,
  ...line
}: RomanizedLine & { language: string }): Promise<string> {
  const manyRead = await findManyReadWords({ targetLanguage: language });
  const key = getLineReadingKey({ ...line, language, manyRead });

  if (key || segmentWords(line.line).length > 1) {
    return key;
  }

  return listReadTiles({ language, lines: [line], manyRead })[0]?.readingKey ?? "";
}
