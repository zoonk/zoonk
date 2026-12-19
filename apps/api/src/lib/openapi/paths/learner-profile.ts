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
  authenticatedErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

export const learnerProfilePaths = {
  "/me/allowance": {
    get: {
      description:
        "Guests and learners see their plan's allowance. New lessons started count, reused or generated; quick explanations and reviews don't.",
      operationId: "getCurrentUserAllowance",
      responses: {
        "200": jsonResponse(allowanceResponseSchema, "Plan, usage and reset times"),
        "401": unauthorizedResponse,
      },
      summary: "Get current user's allowance",
    },
  },
  "/me/learning-profile": {
    get: {
      operationId: "getCurrentUserLearningProfile",
      requestParams: { query: countryLanguageQuerySchema },
      responses: {
        "200": jsonResponse(learningProfileResponseSchema, "Buddy, settings and active goal"),
        "401": unauthorizedResponse,
      },
      summary: "Get current user's learning profile",
    },
    patch: {
      description: "Send only the fields that changed.",
      operationId: "updateCurrentUserLearningProfile",
      requestBody: jsonBody(learningProfileUpdateSchema),
      requestParams: { query: countryLanguageQuerySchema },
      responses: {
        "200": jsonResponse(learningProfileResponseSchema, "Updated learning profile"),
        ...authenticatedErrors,
        "404": errorResponse(
          `The active goal isn't one of the learner's goals. Error code: ${accessErrorCodes.goalNotFound}.`,
        ),
        "422": errorResponse(
          `The buddy's glasses haven't been earned. Error code: ${accessErrorCodes.glassesNotEarned}.`,
        ),
      },
      summary: "Update current user's learning profile",
    },
  },
  "/me/reading-scripts/{language}": {
    put: {
      description:
        "The script the learner reads a language in, one of its `scriptChoices`. Every text of the language they receive afterwards, in lessons, goals, Today, reviews and calls, is written in it, and answers are accepted in either script. Reading Latin, a learner isn't offered the Cyrillic alphabet lesson, and the day's alphabet lesson leaves Today without counting as skipped; reading Cyrillic offers it again unless it was finished or skipped. Sending the saved script again changes nothing.",
      operationId: "setCurrentUserReadingScript",
      requestBody: jsonBody(readingScriptInputSchema),
      requestParams: { path: readingScriptPathParamsSchema },
      responses: {
        "200": jsonResponse(learnerReadingScriptSchema, "The script as saved"),
        ...authenticatedErrors,
        "422": errorResponse(
          `The language is written one way, or the script isn't one of its \`scriptChoices\`. Nothing was saved. Error code: ${accessErrorCodes.readingScriptNotOffered}.`,
        ),
      },
      summary: "Set the script the current user reads a language in",
    },
  },
};
