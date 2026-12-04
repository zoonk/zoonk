import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { z } from "zod";
import { errorSchema } from "./common";

export const passkeyApprovalOptionsSchema = z
  .object({
    allowCredentials: z.array(
      z.object({
        id: z.string(),
        transports: z.array(z.string()).optional(),
        type: z.literal("public-key"),
      }),
    ),
    challenge: z.string(),
    rpId: z.string(),
    timeout: z.int(),
    userVerification: z.literal("required"),
  })
  .meta({
    description:
      "Pass to `navigator.credentials.get()` (`startAuthentication` in `@simplewebauthn/browser`)",
    id: "PasskeyApprovalOptions",
  });

/** The field a high-impact staff write takes once the staff person's passkey signed it. */
export const staffApprovalField = passkeyAssertionSchema
  .optional()
  .meta({
    description:
      "Leave out to get a challenge for this exact write (`428`); then send the same request again with what the staff person's own passkey signed, on Admin's page",
  });

const staffApprovalRequiredSchema = z
  .object({ options: passkeyApprovalOptionsSchema, status: z.literal("approvalNeeded") })
  .meta({ id: "StaffApprovalRequired" });

export const staffApprovalResponses = {
  "403": {
    content: { "application/json": { schema: errorSchema } },
    description:
      "Not staff, or the passkey step failed: `PASSKEY_REQUIRED` (no passkey yet; add one in Main's settings) or `PASSKEY_APPROVAL_REFUSED` (the signature isn't this person's passkey on this exact write, or it was used or expired; ask again)",
  },
  "428": {
    content: { "application/json": { schema: staffApprovalRequiredSchema } },
    description: "The write waits for the staff person's passkey to sign `options.challenge`",
  },
} as const;
