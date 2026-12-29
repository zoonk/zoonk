import { passkeyProofSchema } from "@zoonk/core/users/passkey-proof-contract";
import { accessErrorCodes } from "../../access-error-codes";
import { sessionErrorCodes } from "../../session-error-codes";
import {
  passkeyAttemptResponseSchema,
  passkeyCreationSchema,
  passkeyDeletionResponseSchema,
  passkeySchema,
  passkeyUpdateSchema,
  passkeysResponseSchema,
} from "../schemas/passkeys";
import { passkeyPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
} from "../schemas/responses";

const accountRequiredResponse = errorResponse(
  `A guest has no account to add a passkey to. Error code: ${accessErrorCodes.accountRequired}.`,
);

const codeErrorResponse = errorResponse(
  `Request validation failed, or the email code is wrong or expired. Error codes: ${sessionErrorCodes.emailCodeInvalid}, ${sessionErrorCodes.emailCodeExpired}.`,
);

export const passkeyPaths = {
  "/me/passkeys": {
    get: {
      operationId: "listPasskeys",
      responses: {
        "200": jsonResponse(passkeysResponseSchema, "The account's passkeys"),
        "401": unauthorizedResponse,
        "422": accountRequiredResponse,
      },
      summary: "List the current user's passkeys",
    },
    post: {
      description: "Saves the passkey the device made with the options of an attempt.",
      operationId: "createPasskey",
      requestBody: jsonBody(passkeyCreationSchema),
      responses: {
        "201": jsonResponse(passkeySchema, "The new passkey"),
        "400": errorResponse(
          `Request validation failed, or the passkey doesn't verify or came after its attempt expired. Error code: ${sessionErrorCodes.passkeyInvalid}.`,
        ),
        "401": unauthorizedResponse,
        "403": errorResponse(
          `Nothing proved this change in the last few minutes. Error code: ${sessionErrorCodes.passkeyConfirmationRequired}.`,
        ),
        "422": accountRequiredResponse,
      },
      summary: "Add a passkey",
    },
  },
  "/me/passkeys/attempts": {
    post: {
      description:
        "Starts adding a passkey. A session alone isn't enough. Within ten minutes of signing in with an email code or creating the account, nothing more is; later, the person proves it's them with one of their passkeys or an emailed code. A proof that shows nothing answers with a new `confirmation`.",
      operationId: "createPasskeyAttempt",
      requestBody: jsonBody(passkeyProofSchema),
      responses: {
        "200": jsonResponse(
          passkeyAttemptResponseSchema,
          "The options for the new passkey, or how to prove it's them first",
        ),
        "400": codeErrorResponse,
        "401": unauthorizedResponse,
        "403": errorResponse(
          `Too many wrong email codes. Error code: ${sessionErrorCodes.emailCodeLocked}.`,
        ),
        "422": accountRequiredResponse,
      },
      summary: "Start adding a passkey",
    },
  },
  "/me/passkeys/{passkeyId}": {
    delete: {
      description:
        "Deletes a passkey once the person proved it's them, as `POST /v1/me/passkeys/attempts` asks. Each proof allows one change.",
      operationId: "deletePasskey",
      requestBody: jsonBody(passkeyProofSchema),
      requestParams: { path: passkeyPathParamsSchema },
      responses: {
        "200": jsonResponse(
          passkeyDeletionResponseSchema,
          "Deleted, or how to prove it's them first",
        ),
        "400": codeErrorResponse,
        "401": unauthorizedResponse,
        "403": errorResponse(
          `Too many wrong email codes, or another change used the proof first. Error codes: ${sessionErrorCodes.emailCodeLocked}, ${sessionErrorCodes.passkeyConfirmationRequired}.`,
        ),
        "404": notFoundResponse,
        "422": accountRequiredResponse,
      },
      summary: "Delete a passkey",
    },
    patch: {
      operationId: "updatePasskey",
      requestBody: jsonBody(passkeyUpdateSchema),
      requestParams: { path: passkeyPathParamsSchema },
      responses: {
        "200": jsonResponse(passkeySchema, "The renamed passkey"),
        ...authenticatedErrors,
        "404": notFoundResponse,
        "422": accountRequiredResponse,
      },
      summary: "Rename a passkey",
    },
  },
};
