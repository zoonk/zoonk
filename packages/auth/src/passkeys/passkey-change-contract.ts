import { z } from "zod";
import { passkeyAssertionSchema } from "./passkey-approval-contract";

/** Better Auth's ids are text; this only keeps an absurd one out of a stored identifier. */
const MAX_PASSKEY_ID_LENGTH = 64;

const passkeyIdSchema = z.string().min(1).max(MAX_PASSKEY_ID_LENGTH);

/** A change to an account's passkeys that one of its existing passkeys has to confirm. */
export const passkeyChangeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("add") }),
  z.strictObject({ action: z.literal("delete"), passkeyId: passkeyIdSchema }),
]);

export const passkeyDeletionSchema = z.strictObject({ passkeyId: passkeyIdSchema });

/** What a device needs to stop offering a passkey its account no longer has, as WebAuthn names it. */
export type DeletedPasskey = { credentialId: string; rpId: string };

export type PasskeyChange = z.infer<typeof passkeyChangeSchema>;

export const passkeyChangeApprovalSchema = z.strictObject({
  assertion: passkeyAssertionSchema,
  change: passkeyChangeSchema,
});

export const PASSKEY_CHANGE_ERROR_CODES = {
  confirmationInvalid: "PASSKEY_CONFIRMATION_INVALID",
  confirmationRequired: "PASSKEY_CONFIRMATION_REQUIRED",
} as const;
