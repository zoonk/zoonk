import { createHmac, randomBytes, randomInt } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { CLAIM_CODE_LENGTH } from "./claim-contract";

const CODE_MIN = 10 ** (CLAIM_CODE_LENGTH - 1);
const CODE_LIMIT = 10 ** CLAIM_CODE_LENGTH;
const NONCE_BYTES = 32;
const DIGEST_DIGITS = 12;
const HEX = 16;

export function digest(value: string) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("Missing auth secret");
  }

  return createHmac("sha256", secret).update(value).digest("hex");
}

export function randomCode() {
  return String(randomInt(CODE_MIN, CODE_LIMIT));
}

export function newNonce() {
  return randomBytes(NONCE_BYTES).toString("base64url");
}

/**
 * The code of a stored nonce. It's worked out with our secret, so nothing readable is stored and
 * asking again can mail the code someone may already have.
 */
export function codeOf({ identifier, value }: { identifier: string; value: string }) {
  const number = Number.parseInt(digest(`${identifier}:${value}`).slice(0, DIGEST_DIGITS), HEX);
  return String(CODE_MIN + (number % (CODE_LIMIT - CODE_MIN)));
}
