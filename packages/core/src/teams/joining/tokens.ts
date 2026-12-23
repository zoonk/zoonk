import "server-only";
import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;

/** A link carries the token and the database only its digest, so nobody who reads one can open the other. */
export function digestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}
