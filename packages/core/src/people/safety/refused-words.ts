/** Words others would see, under the row or the field they're in. */
export type PageWord = { id: string; text: string };

/** `ids` and `texts`: the things whose words didn't pass, and those words as they were sent. */
export type RefusedWords = { ids: string[]; status: "refused"; texts: string[] };

/** `refused`: the answer for each of `words`, in order. Null when they all passed. */
export function toRefusedWords(
  words: readonly PageWord[],
  refused: readonly boolean[],
): RefusedWords | null {
  const found = words.filter((_, index) => refused[index]);

  return found.length > 0
    ? {
        ids: [...new Set(found.map(({ id }) => id))],
        status: "refused",
        texts: [...new Set(found.map(({ text }) => text))],
      }
    : null;
}
