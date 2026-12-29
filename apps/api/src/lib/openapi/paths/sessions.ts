import { nativeAppleCredentialsSchema } from "@zoonk/auth/native-apple-contract";
import { RESTORE_KEY_RP_ID } from "@zoonk/auth/restore-keys/restore-key-contract";
import { z } from "zod";
import { accessErrorCodes } from "../../access-error-codes";
import { sessionErrorCodes } from "../../session-error-codes";
import { playIntegrityHeaderParamsSchema } from "../schemas/app-attest";
import { passkeyAttemptSchema, passkeySessionRequestSchema } from "../schemas/passkeys";
import {
  errorResponse,
  forbiddenResponse,
  jsonBody,
  jsonResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
} from "../schemas/responses";
import {
  emailCodeSessionRequestSchema,
  emailSignInCodeRequestSchema,
  googleSessionRequestSchema,
  restoreKeyRequestBodySchema,
  restoreKeySessionRequestBodySchema,
  restoreKeySessionResponseSchema,
  sessionTokenResponseSchema,
} from "../schemas/sessions";
import { PUBLIC_SECURITY } from "../security";

const sessionTokenResponse = jsonResponse(
  sessionTokenResponseSchema,
  "Zoonk bearer session created",
);

const accountDisabledResponse = errorResponse(
  `Account disabled. Error code: ${sessionErrorCodes.accountDisabled}.`,
);

const appleAuthorizationResponse = errorResponse(
  `Apple authorization is invalid or expired. Error code: ${sessionErrorCodes.appleAuthorizationInvalid}.`,
);

const emailCodeErrorResponse = errorResponse(
  `Request validation failed, the email code is invalid or expired, or a new account uses a temporary email address. Error codes include: ${sessionErrorCodes.emailCodeInvalid}, ${sessionErrorCodes.emailCodeExpired}, ${sessionErrorCodes.disposableEmail}.`,
);

const signupValidationResponse = errorResponse(
  `Request validation failed or a new account uses a temporary email address. Error code: ${sessionErrorCodes.disposableEmail}. Existing accounts and supported privacy aliases remain allowed.`,
);

const emailCodeForbiddenResponse = errorResponse(
  `Account disabled or email code locked. Error codes: ${sessionErrorCodes.accountDisabled}, ${sessionErrorCodes.emailCodeLocked}.`,
);

const untrustedOriginResponse = errorResponse(
  `The request has browser fetch metadata (Sec-Fetch-*) without an Origin Zoonk trusts. Error codes: ${accessErrorCodes.untrustedOrigin}.`,
);

const googleAuthorizationResponse = errorResponse(
  `Google authorization is invalid or expired. Error code: ${sessionErrorCodes.googleAuthorizationInvalid}.`,
);

const RESTORE_KEY_CHALLENGE = `Make the key's WebAuthn request over a fresh challenge from \`POST /v1/app-attest/challenges\`, with the RP ID \`${RESTORE_KEY_RP_ID}\`.`;

const restoreKeyChallengeResponse = errorResponse(
  `Request validation failed, the challenge wasn't issued here or was already used or expired, or the JSON isn't a credential response. Keep the key and try again with a new challenge. Error codes include: ${sessionErrorCodes.restoreKeyChallengeInvalid}, ${sessionErrorCodes.restoreKeyResponseMalformed}.`,
);

export const authRateLimitResponse = {
  ...tooManyRequestsResponse,
  description: `Request rate limit exceeded. Error code: ${sessionErrorCodes.rateLimitExceeded}.`,
  headers: z.object({
    "Retry-After": z
      .number()
      .int()
      .nonnegative()
      .meta({ description: "Seconds until another attempt can be made" }),
  }),
} as const;

export const sessionPaths = {
  "/email-sign-in-codes": {
    post: {
      description: `Emails a sign-in code; signing in with it creates the account the first time. All sends retain Better Auth's IP rate limit.`,
      operationId: "createEmailSignInCode",
      requestBody: jsonBody(emailSignInCodeRequestSchema),
      responses: {
        "204": { description: "Sign-in code sent" },
        "400": signupValidationResponse,
        "403": untrustedOriginResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Send an email sign-in code",
    },
  },
  "/passkey-sign-in-attempts": {
    post: {
      description:
        "Starts signing in with a passkey. Nothing says whose, so the device offers the ones it has.",
      operationId: "createPasskeySignInAttempt",
      responses: {
        "201": jsonResponse(passkeyAttemptSchema, "What the device's passkey prompt needs"),
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Start signing in with a passkey",
    },
  },
  "/sessions/apple": {
    post: {
      operationId: "createAppleSession",
      requestBody: jsonBody(nativeAppleCredentialsSchema),
      responses: {
        "200": sessionTokenResponse,
        "400": signupValidationResponse,
        "401": appleAuthorizationResponse,
        "403": accountDisabledResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Sign in with Apple",
    },
  },
  "/sessions/current": {
    delete: {
      description:
        "Deletes the supplied session. Repeating the request after deletion is a 204 no-op.",
      operationId: "deleteCurrentSession",
      responses: {
        "204": { description: "Current session deleted or already absent" },
        "403": forbiddenResponse,
      },
      summary: "Sign out",
    },
  },
  "/sessions/current/restore-keys": {
    post: {
      description: `Registers the restore key the Android app made with Credential Manager's Restore Credentials after this session signed in, so the learner's next phone signs in with \`POST /v1/sessions/restore-key\`. ${RESTORE_KEY_CHALLENGE} Use ES256 or RS256, attestation \`none\` and a discoverable credential; user verification isn't required. In production, the request also carries a Play Integrity token in the \`X-Play-Integrity-*\` headers, made over a second challenge from \`POST /v1/app-attest/challenges\` with the operation \`restore-key\` and the registration's \`id\`. The key signs in only while this session lasts: signing out, deleting the account or a guest creating an account ends it on every phone. A session keeps one key: registering another replaces it, and registering the same key again is a no-op.`,
      operationId: "createRestoreKey",
      requestBody: jsonBody(restoreKeyRequestBodySchema),
      requestParams: { header: playIntegrityHeaderParamsSchema },
      responses: {
        "204": { description: "Restore key registered, or already registered for this session" },
        "400": errorResponse(
          `Request validation failed, the challenge wasn't issued here or was already used or expired, the registration is malformed, doesn't verify (origin, RP ID, algorithm) or names a key another session registered, or the session is an admin's impersonation of a learner. Error codes include: ${sessionErrorCodes.restoreKeyChallengeInvalid}, ${sessionErrorCodes.restoreKeyResponseMalformed}, ${sessionErrorCodes.restoreKeyRegistrationInvalid}.`,
        ),
        "401": unauthorizedResponse,
        "403": errorResponse(
          `In production, the request had no valid Play Integrity proof for this key. Error code: ${accessErrorCodes.botDetected}.`,
        ),
        "429": authRateLimitResponse,
      },
      summary: "Register a restore key",
    },
  },
  "/sessions/email-code": {
    post: {
      description: `Signs in with the code from \`POST /v1/email-sign-in-codes\`, creating the account the first time.`,
      operationId: "createEmailCodeSession",
      requestBody: jsonBody(emailCodeSessionRequestSchema),
      responses: {
        "200": sessionTokenResponse,
        "400": emailCodeErrorResponse,
        "403": emailCodeForbiddenResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Sign in with an email code",
    },
  },
  "/sessions/google": {
    post: {
      operationId: "createGoogleSession",
      requestBody: jsonBody(googleSessionRequestSchema),
      responses: {
        "200": sessionTokenResponse,
        "400": signupValidationResponse,
        "401": googleAuthorizationResponse,
        "403": accountDisabledResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Sign in with Google",
    },
  },
  "/sessions/passkey": {
    post: {
      description:
        "Signs in the account a passkey belongs to, with the options from `POST /v1/passkey-sign-in-attempts`. A passkey never creates an account.",
      operationId: "createPasskeySession",
      requestBody: jsonBody(passkeySessionRequestSchema),
      responses: {
        "200": sessionTokenResponse,
        "400": errorResponse(
          `Request validation failed, or the answer doesn't verify or came after its attempt expired. Error code: ${sessionErrorCodes.passkeyInvalid}.`,
        ),
        "401": errorResponse(
          `The passkey was deleted from its account. Error code: ${sessionErrorCodes.passkeyNotFound}.`,
        ),
        "403": accountDisabledResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Sign in with a passkey",
    },
  },
  "/sessions/restore-key": {
    post: {
      description: `Signs a new phone in with the restore key Google moved to it from the learner's previous phone, creating a new session for that learner, guests included. The previous phone keeps its own session, and this key signs in only while that session lasts, so register a new key for the new session with \`POST /v1/sessions/current/restore-keys\`. ${RESTORE_KEY_CHALLENGE} No bot proof is needed: the key's signature is the proof. A 5xx means keys can't be checked right now, so keep the key and try again later.`,
      operationId: "createRestoreKeySession",
      requestBody: jsonBody(restoreKeySessionRequestBodySchema),
      responses: {
        "200": jsonResponse(
          restoreKeySessionResponseSchema,
          "Zoonk bearer session created for the key's learner",
        ),
        "400": restoreKeyChallengeResponse,
        "401": errorResponse(
          `This restore key can't sign in: it's unknown, its signature or RP ID is wrong, or the session that registered it ended. Delete the key. Error code: ${sessionErrorCodes.restoreKeyInvalid}.`,
        ),
        "403": accountDisabledResponse,
        "429": authRateLimitResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Sign in with a restore key",
    },
  },
};
