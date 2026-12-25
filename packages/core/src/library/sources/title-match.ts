import { NO_SPACE_SCRIPT, removeAccents } from "@zoonk/utils/string";

const MIN_WORD_LENGTH = 3;

const MIN_SHARED_WORDS = 0.6;

const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

export function toPairs(text: string): string[] {
  return Array.from({ length: Math.max(0, text.length - 1) }, (_, index) =>
    text.slice(index, index + 2),
  );
}

/** Japanese puts spaces in a title wherever it likes, so its characters are compared in pairs. */
function toWords(title: string): Set<string> {
  const words = removeAccents(title.toLowerCase()).match(WORD_PATTERN) ?? [];
  const unspaced = words.filter((word) => NO_SPACE_SCRIPT.test(word));

  return new Set([
    ...words.filter((word) => word.length >= MIN_WORD_LENGTH && !NO_SPACE_SCRIPT.test(word)),
    ...toPairs(unspaced.join("")),
  ]);
}

/** Titles on a publisher's page and on the document's cover rarely match exactly. */
export function isSameDocumentTitle({
  found,
  uploaded,
}: {
  found: string;
  uploaded: string;
}): boolean {
  const foundWords = toWords(found);
  const uploadedWords = toWords(uploaded);
  const smaller = foundWords.size <= uploadedWords.size ? foundWords : uploadedWords;
  const larger = smaller === foundWords ? uploadedWords : foundWords;

  if (smaller.size === 0) {
    return false;
  }

  const shared = [...smaller].filter((word) => larger.has(word)).length;

  return shared / smaller.size >= MIN_SHARED_WORDS;
}
