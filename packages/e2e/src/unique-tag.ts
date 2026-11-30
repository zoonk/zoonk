import { randomUUID } from "node:crypto";

const DEFAULT_SUFFIX_LENGTH = 8;
const LETTERS_FOR_HEX = "abcdefghijklmnop";
const HEX_RADIX = 16;

/** Starts with a letter so rich text doesn't typeset an all-digit tag as a number. */
export function uniqueTag(length = DEFAULT_SUFFIX_LENGTH): string {
  const uuid = randomUUID();
  const initial = LETTERS_FOR_HEX.charAt(Number.parseInt(uuid.slice(0, 1), HEX_RADIX));
  return initial + uuid.slice(1, length);
}
