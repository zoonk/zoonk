import { randomInt } from "node:crypto";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const TAG_LENGTH = 8;

/** A well-formed language tag no other test uses, for content stored once per language pair. */
export function uniqueLanguage(): string {
  return Array.from({ length: TAG_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
}
