/**
 * What a code is written with. Nothing that reads as something else on a board or a bad printer, and no
 * vowels, so none spells a word.
 */
export const CODE_LETTERS = "2345679BCDFGHJKMNPQRTVWXY";

export const CODE_LENGTH = 6;
const HALF = CODE_LENGTH / 2;

/** What people type for a letter that isn't there. */
const MISREAD = new Map([
  ["8", "B"],
  ["S", "5"],
  ["Z", "2"],
]);

/** A code as someone typed it: any case, with or without its dash. */
export function readTypedCode(typed: string): string {
  return typed
    .toUpperCase()
    .replaceAll(/[8SZ]/gu, (letter) => MISREAD.get(letter) ?? letter)
    .replaceAll(new RegExp(`[^${CODE_LETTERS}]`, "gu"), "")
    .slice(0, CODE_LENGTH);
}

/** `K7M-2QP`, as it's read out and printed. */
export function showCode(code: string): string {
  return `${code.slice(0, HALF)}-${code.slice(HALF)}`;
}
