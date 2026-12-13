import "server-only";
import { randomBytes } from "node:crypto";
import { MIND_MAP_SHARE_CODE_ALPHABET, MIND_MAP_SHARE_CODE_LENGTH } from "../own-map-contract";

/**
 * 80 random bits: each byte picks one of 32 characters, and 256 is a multiple of 32, so every
 * character is equally likely. A collision fails the unique index and the request's retry draws
 * again.
 */
export function createShareCode(): string {
  return Array.from(
    randomBytes(MIND_MAP_SHARE_CODE_LENGTH),
    (byte) => MIND_MAP_SHARE_CODE_ALPHABET[byte % MIND_MAP_SHARE_CODE_ALPHABET.length],
  ).join("");
}
