import { z } from "zod";
import { credentialResponseJsonSchema } from "../passkeys/passkey-attempt-contract";

/** The Android app creates and reads its restore keys for this RP ID, so changing it strands every key. */
export const RESTORE_KEY_RP_ID = "www.zoonk.com";

export const RESTORE_KEY_ERROR_CODES = {
  challengeInvalid: "RESTORE_KEY_CHALLENGE_INVALID",
  keyInvalid: "RESTORE_KEY_INVALID",
  registrationInvalid: "RESTORE_KEY_REGISTRATION_INVALID",
  responseMalformed: "RESTORE_KEY_RESPONSE_MALFORMED",
} as const;

export const restoreKeyRequestSchema = z
  .object({ registrationResponseJson: credentialResponseJsonSchema })
  .strict();

export const restoreKeySessionRequestSchema = z
  .object({ authenticationResponseJson: credentialResponseJsonSchema })
  .strict();
