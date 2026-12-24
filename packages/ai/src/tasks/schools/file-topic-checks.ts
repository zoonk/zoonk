import { normalizeString } from "@zoonk/utils/string";

/** With a space on each side, so a word is never found inside another. */
function toWords(text: string): string {
  return ` ${normalizeString(text)
    .replaceAll(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()} `;
}

/** Whether a topic quotes words the file really has. One that quotes nothing was made up. */
export function isQuoted({ file, quote }: { file: string; quote: string }): boolean {
  const words = toWords(quote);
  return words.trim() !== "" && toWords(file).includes(words);
}
