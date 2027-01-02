import { toWords } from "./words";

/** What somebody typed so far. `isTyping` says its last word may still be growing. */
export type Typed = { isTyping: boolean; words: string[] };

const ORDINAL_MARK = /(?<=\d)[ºª°]/gu;

export function readTyped(text: string): Typed {
  return {
    isTyping: /[\p{L}\p{M}\p{N}]$/u.test(text),
    words: toWords(text.replaceAll(ORDINAL_MARK, " ")),
  };
}

/** Whether the word at this place is done, so it's compared whole. */
export function isWordDone({ at, typed }: { at: number; typed: Typed }): boolean {
  return !typed.isTyping || at < typed.words.length - 1;
}
