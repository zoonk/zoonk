import { countryLanguageQuerySchema } from "@zoonk/core/goals/country-catalog";
import { learningProfileUpdateSchema } from "@zoonk/core/profile/learning-profile-contract";
import { accessErrorCodes } from "../../access-error-codes";
import { allowanceResponseSchema } from "../schemas/allowance";
import { learningProfileResponseSchema } from "../schemas/learning-profile";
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
};
