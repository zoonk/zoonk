import "server-only";
import { randomBytes } from "node:crypto";
import { CODE_ALPHABET } from "./code-alphabet";

/**
 * Each byte picks one of 32 characters, and 256 is a multiple of 32, so every character is equally
 * likely. A collision fails the unique index and the request's retry draws again.
 */
export function createRandomCode(length: number): string {
  return Array.from(randomBytes(length), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join(
    "",
  );
}
