import { z } from "zod";
import { accountDataExportSchema } from "../schemas/account-export";
import {
  meDeletionResponseSchema,
  meDeletionSchema,
  meResponseSchema,
  meUpdateSchema,
} from "../schemas/me";
import {
  badRequestResponse,
  conflictResponse,
  forbiddenResponse,
  internalErrorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";
import { usernameSuggestionResponseSchema } from "../schemas/usernames";
import { PUBLIC_SECURITY } from "../security";

export const accountPaths = {
  "/auth/health": {
    get: {
      operationId: "getAuthHealth",
      responses: {
        "200": {
          content: { "application/json": { schema: z.object({ status: z.literal("ok") }) } },
          description: "Service is healthy",
        },
      },
      security: PUBLIC_SECURITY,
      summary: "Health check",
      tags: ["Health"],
    },
  },
  "/me": {
    delete: {
      description:
        "Ends website Plus immediately before deleting the account. Store subscriptions must be canceled in their store.",
      operationId: "deleteCurrentUser",
      requestBody: jsonBody(meDeletionSchema),
      responses: {
        "200": jsonResponse(
          meDeletionResponseSchema,
          "Account deleted with provider revocation outcome",
        ),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "403": forbiddenResponse,
        "500": internalErrorResponse,
      },
      summary: "Delete current user's account",
      tags: ["Account"],
    },
    get: {
      operationId: "getCurrentUser",
      responses: {
        "200": jsonResponse(meResponseSchema, "Current user and account state"),
        "401": unauthorizedResponse,
      },
      summary: "Get current user",
      tags: ["Account"],
    },
    patch: {
      operationId: "updateCurrentUser",
      requestBody: jsonBody(meUpdateSchema),
      responses: {
        "200": jsonResponse(meResponseSchema, "Updated user and account state"),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "403": forbiddenResponse,
        "409": conflictResponse,
        "500": internalErrorResponse,
      },
      summary: "Update current user",
      tags: ["Account"],
    },
  },
  "/me/export": {
    get: {
      description:
        "Everything Zoonk keeps about the learner as one JSON download: the account, learning profile, goals and plans, the progress ledger, answers, skills, mistakes, milestones, memory and feedback, and what's theirs at a company that trains them.",
      operationId: "exportCurrentUserData",
      responses: {
        "200": jsonResponse(accountDataExportSchema, "The learner's data, sent as an attachment"),
        "401": unauthorizedResponse,
      },
      summary: "Export the current user's data",
      tags: ["Account"],
    },
  },
  "/me/username-suggestion": {
    get: {
      description:
        "What profile setup suggests for a new account, as main's setup page does. Availability is advisory: the profile update decides.",
      operationId: "getCurrentUserUsernameSuggestion",
      responses: {
        "200": jsonResponse(usernameSuggestionResponseSchema, "The suggested username"),
        "401": unauthorizedResponse,
      },
      summary: "Suggest a username for the current user",
      tags: ["Account"],
    },
  },
};
