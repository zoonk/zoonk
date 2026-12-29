import { inReadingScript } from "@zoonk/utils/reading-script";
import { NO_SPACE_SCRIPT } from "@zoonk/utils/string";

/**
 * A line's words in a row, with a space at each end so a match starts and ends on whole words. A
 * language written in two scripts is keyed in Latin, since a learner types it in either one.
 */
export function toLineKey({ language, text }: { language: string; text: string }): string {
  const words = inReadingScript({ language, script: "Latn", text })
    .normalize("NFC")
    .toLocaleLowerCase(language)
    .match(/[\p{L}\p{M}\p{N}]+/gu);

  return ` ${(words ?? []).join(" ")} `;
}

/** Finds which words and phrases a line holds, whole and in the form they were taught. */
export function createWordFinder<TWord extends { text: string }>({
  language,
  words,
}: {
  language: string;
  words: readonly TWord[];
}): (line: string) => TWord[] {
  const keyed = words
    .map((word) => ({
      key: toLineKey({ language, text: word.text }),
      unspaced: NO_SPACE_SCRIPT.test(word.text),
      word,
    }))
    .filter(({ key }) => key.trim());

  return (line) => {
    const key = toLineKey({ language, text: line });
    const unspacedKey = key.replaceAll(" ", "");

    return keyed.flatMap(({ key: wanted, unspaced, word }) => {
      const found = unspaced
        ? unspacedKey.includes(wanted.replaceAll(" ", ""))
        : key.includes(wanted);

      return found ? [word] : [];
    });
  };
}
