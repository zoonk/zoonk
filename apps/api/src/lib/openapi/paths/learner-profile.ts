import { countryLanguageQuerySchema } from "@zoonk/core/goals/country-catalog";
import {
  learnerReadingScriptSchema,
  readingScriptInputSchema,
} from "@zoonk/core/language/reading-script/reading-script-contract";
import { learningProfileUpdateSchema } from "@zoonk/core/profile/learning-profile-contract";
import { accessErrorCodes } from "../../access-error-codes";
import { allowanceResponseSchema } from "../schemas/allowance";
import { learningProfileResponseSchema } from "../schemas/learning-profile";
import { readingScriptPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const learnerProfilePaths = {
  "/me/allowance": {
    get: {
      description:
        "Guests and learners see their plan's allowance. New lessons started count, reused or generated; quick explanations and reviews don't.",
      operationId: "getCurrentUserAllowance",
      responses: {
        "200": {
          content: { "application/json": { schema: allowanceResponseSchema } },
          description: "Plan, usage and reset times",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get current user's allowance",
      tags: ["Account"],
    },
  },
  "/me/learning-profile": {
    get: {
      operationId: "getCurrentUserLearningProfile",
      requestParams: { query: countryLanguageQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: learningProfileResponseSchema } },
          description: "Buddy, settings and active goal",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get current user's learning profile",
      tags: ["Account"],
    },
    patch: {
      description: "Send only the fields that changed.",
      operationId: "updateCurrentUserLearningProfile",
      requestBody: {
        content: { "application/json": { schema: learningProfileUpdateSchema } },
        required: true,
      },
      requestParams: { query: countryLanguageQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: learningProfileResponseSchema } },
          description: "Updated learning profile",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": {
          ...notFoundResponse,
          description: `The active goal isn't one of the learner's goals. Error code: ${accessErrorCodes.goalNotFound}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `The buddy's glasses haven't been earned. Error code: ${accessErrorCodes.glassesNotEarned}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Update current user's learning profile",
      tags: ["Account"],
    },
  },
  "/me/reading-scripts/{language}": {
    put: {
      description:
        "The script the learner reads a language in, one of its `scriptChoices`. Every text of the language they receive afterwards, in lessons, goals, Today, reviews and calls, is written in it, and answers are accepted in either script. Reading Latin, a learner isn't offered the Cyrillic alphabet lesson, and the day's alphabet lesson leaves Today without counting as skipped; reading Cyrillic offers it again unless it was finished or skipped. Sending the saved script again changes nothing.",
      operationId: "setCurrentUserReadingScript",
      requestBody: {
        content: { "application/json": { schema: readingScriptInputSchema } },
        required: true,
      },
      requestParams: { path: readingScriptPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: learnerReadingScriptSchema } },
          description: "The script as saved",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "422": {
          ...unprocessableEntityResponse,
          description: `The language is written one way, or the script isn't one of its \`scriptChoices\`. Nothing was saved. Error code: ${accessErrorCodes.readingScriptNotOffered}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Set the script the current user reads a language in",
      tags: ["Account"],
    },
  },
};
