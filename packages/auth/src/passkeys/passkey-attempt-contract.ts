import { z } from "zod";

export const PASSKEY_CHALLENGE_COOKIE = "better-auth-passkey";

/** Brings a login page the token its prompt answers with, and brings it back. */
export const PASSKEY_ATTEMPT_HEADER = "zoonk-passkey-attempt";

/** One signed cookie and nothing after it, so a client can't slip in another. */
const ATTEMPT_TOKEN = new RegExp(`^[\\w.-]*${PASSKEY_CHALLENGE_COOKIE}=[\\w.%-]+$`, "u");
const MAX_ATTEMPT_TOKEN_LENGTH = 512;

/** A registration with an RS256 key and its attestation runs about a kilobyte. */
const MAX_RESPONSE_JSON_LENGTH = 16_384;

export function isPasskeyAttemptToken(token: string): boolean {
  return ATTEMPT_TOKEN.test(token);
}

export const passkeyAttemptTokenSchema = z
  .string()
  .max(MAX_ATTEMPT_TOKEN_LENGTH)
  .refine((token) => isPasskeyAttemptToken(token));

/** What a device's credential prompt answered, in WebAuthn's own JSON. */
export const credentialResponseJsonSchema = z.string().min(1).max(MAX_RESPONSE_JSON_LENGTH);
