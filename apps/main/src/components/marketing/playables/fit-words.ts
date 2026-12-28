const WIDE_LETTERS = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/gu;

/** A letter's width as a part of its size: about the widest a bold line of each script comes to. */
const LETTER = 0.6;
const WIDE = 1;

/** The room a drawing's words take in any language, since only the lesson's own were measured. */
export function wordsWidth(words: string, size: number): number {
  const wide = words.match(WIDE_LETTERS)?.length ?? 0;
  return size * (wide * WIDE + (words.length - wide) * LETTER);
}
