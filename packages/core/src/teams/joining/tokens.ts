import "server-only";
import { randomBytes } from "node:crypto";
import { sha256 } from "@zoonk/utils/sha256";

const TOKEN_BYTES = 32;

/** A link carries the token and the database only its digest, so nobody who reads one can open the other. */
export function digestToken(token: string): string {
  return sha256(token);
}

export function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/**
 * Written with every change of somebody's email: the way in we sent went to the address before, and may not sign
 * anybody in as the one after.
 */
export const NO_INVITATION = { inviteDigest: null, inviteEndsAt: null, inviteUsedAt: null };
