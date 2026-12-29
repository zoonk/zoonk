import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { credentialResponseJsonSchema } from "@zoonk/auth/passkeys/passkey-attempt-contract";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";

const EMAIL_CODE = /^\d{6}$/u;

/** What shows that a change to someone's passkeys comes from them. Better Auth caps wrong codes. */
export const passkeyProofSchema = z
  .object({
    emailCode: z
      .string()
      .regex(EMAIL_CODE)
      .optional()
      .meta({ description: "The code `POST /v1/email-sign-in-codes` sent to the account's email" }),
    passkeyResponseJson: credentialResponseJsonSchema
      .refine((json) => passkeyAssertionSchema.safeParse(parseJsonOrNull(json)).success)
      .optional()
      .meta({
        description:
          "What one of the account's passkeys answered to the confirmation's `requestJson`, as WebAuthn's `AuthenticationResponseJSON`",
      }),
  })
  .strict()
  .meta({ id: "PasskeyProof" });

export type PasskeyProof = z.infer<typeof passkeyProofSchema>;
