/**
 * What a code is written with. Nothing that reads as something else on a board or a bad printer, and no
 * vowels, so none spells a word.
 */
export const CODE_LETTERS = "2345679BCDFGHJKMNPQRTVWXY";

/** A class's code opens nothing without a child's own key, and a card's is only tried against that child's. */
export const CODE_LENGTH = 6;
/** An invitation opens by itself everything one adult may see, so nobody comes across one by trying. */
export const INVITATION_LENGTH = 8;

/** What people type for a letter that isn't there. */
const MISREAD = new Map([
  ["8", "B"],
  ["S", "5"],
  ["Z", "2"],
]);

/** A code as someone typed it: any case, with or without its dash. */
export function readTypedCode(typed: string, length = CODE_LENGTH): string {
  return typed
    .toUpperCase()
    .replaceAll(/[8SZ]/gu, (letter) => MISREAD.get(letter) ?? letter)
    .replaceAll(new RegExp(`[^${CODE_LETTERS}]`, "gu"), "")
    .slice(0, length);
}

/** `K7M-2QP`, as it's read out and printed. */
export function showCode(code: string): string {
  const half = code.length / 2;
  return `${code.slice(0, half)}-${code.slice(half)}`;
}
