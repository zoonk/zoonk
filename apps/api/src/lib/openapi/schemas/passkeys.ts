import {
  credentialResponseJsonSchema,
  passkeyAttemptTokenSchema,
} from "@zoonk/auth/passkeys/passkey-attempt-contract";
import { z } from "zod";

const MAX_PASSKEY_NAME_LENGTH = 50;

const attemptTokenSchema = passkeyAttemptTokenSchema.meta({
  description: "The `attemptToken` these options came with, unchanged",
});

const passkeyNameSchema = z.string().trim().min(1).max(MAX_PASSKEY_NAME_LENGTH);

export const passkeyAttemptSchema = z
  .object({
    attemptToken: z
      .string()
      .meta({
        description:
          "Names the single-use challenge in `requestJson`, which lasts a day to sign in and five minutes to add a passkey",
      }),
    requestJson: z
      .string()
      .meta({
        description:
          "What the device's passkey prompt takes, in WebAuthn's own JSON: `PublicKeyCredentialRequestOptionsJSON` to log in, `PublicKeyCredentialCreationOptionsJSON` to add a passkey. Its RP ID is the address the app has to be associated with.",
      }),
  })
  .meta({ id: "PasskeyAttempt" });

export const passkeySessionRequestSchema = z
  .object({
    attemptToken: attemptTokenSchema,
    responseJson: credentialResponseJsonSchema.meta({
      description: "The passkey's answer, as WebAuthn's `AuthenticationResponseJSON`",
    }),
  })
  .strict()
  .meta({ id: "PasskeySessionRequest" });

export const passkeySchema = z
  .object({
    createdAt: z.iso.datetime().nullable(),
    id: z.string(),
    name: z
      .string()
      .nullable()
      .meta({
        description: "The device it was made on, until the person renames it. Null when unknown.",
      }),
  })
  .meta({ id: "Passkey" });

export const passkeysResponseSchema = z
  .object({ passkeys: z.array(passkeySchema).meta({ description: "Oldest first" }) })
  .meta({ id: "PasskeysResponse" });

const passkeyConfirmationSchema = z
  .object({
    emailCodeWorks: z
      .boolean()
      .meta({
        description:
          "Whether a code sent with `POST /v1/email-sign-in-codes` proves it. False for someone who approves changes with a passkey and has one.",
      }),
    requestJson: z
      .string()
      .nullable()
      .meta({
        description:
          "The options for one of the account's passkeys to prove it, as WebAuthn's `PublicKeyCredentialRequestOptionsJSON`. Null when the account has none.",
      }),
  })
  .meta({ id: "PasskeyConfirmation" });

export const passkeyAttemptResponseSchema = z
  .object({
    attempt: passkeyAttemptSchema
      .nullable()
      .meta({ description: "Set once nothing more has to be proved" }),
    confirmation: passkeyConfirmationSchema
      .nullable()
      .meta({
        description:
          "Set when the person has to prove it's them first. Send the same request again with the proof.",
      }),
  })
  .meta({ id: "PasskeyAttemptResponse" });

export const passkeyCreationSchema = z
  .object({
    attemptToken: attemptTokenSchema,
    name: passkeyNameSchema.optional().meta({ description: "The device it was made on" }),
    responseJson: credentialResponseJsonSchema.meta({
      description: "The new passkey, as WebAuthn's `RegistrationResponseJSON`",
    }),
  })
  .strict()
  .meta({ id: "PasskeyCreation" });

export const passkeyUpdateSchema = z
  .object({ name: passkeyNameSchema })
  .strict()
  .meta({ id: "PasskeyUpdate" });

const deletedPasskeySchema = z
  .object({
    credentialId: z.string().meta({ description: "The passkey's own WebAuthn credential ID" }),
    rpId: z.string().meta({ description: "The address the passkey belongs to" }),
  })
  .meta({ id: "DeletedPasskey" });

export const passkeyDeletionResponseSchema = z
  .object({
    confirmation: passkeyConfirmationSchema
      .nullable()
      .meta({
        description:
          "Null once the passkey is deleted. Set when the person has to prove it's them first, with nothing deleted yet. Send the same request again with the proof.",
      }),
    deletedPasskey: deletedPasskeySchema
      .nullable()
      .meta({
        description:
          "Set once the passkey is deleted. The device keeps its own copy, and these two values name it, as WebAuthn's `UnknownCredentialOptions`.",
      }),
  })
  .meta({ id: "PasskeyDeletionResponse" });
