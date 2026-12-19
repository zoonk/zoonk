import { sayingEditSchema, sayingInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { sayingPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { howYouLearnResponseSchema, sayingResponseSchema } from "../schemas/sayings";
import { AUTHENTICATED_SECURITY } from "../security";

const TAGS = ["Profile"];

export const howYouLearnPaths = {
  "/me/how-you-learn": {
    get: {
      description: "The learner's own sentences about how they learn.",
      operationId: "getHowYouLearn",
      responses: {
        "200": {
          content: { "application/json": { schema: howYouLearnResponseSchema } },
          description: "Current sayings",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get how the current learner learns",
      tags: TAGS,
    },
  },
  "/me/sayings": {
    post: {
      description: "Saves a sentence the learner wrote about how they learn, word for word.",
      operationId: "createSaying",
      requestBody: {
        content: { "application/json": { schema: sayingInputSchema } },
        required: true,
      },
      responses: {
        "201": {
          content: { "application/json": { schema: sayingResponseSchema } },
          description: "The saved saying",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": { ...notFoundResponse, description: "The goal isn't the learner's" },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Add a saying",
      tags: TAGS,
    },
  },
  "/me/sayings/{sayingId}": {
    delete: {
      description: "Removes one of the learner's sayings from everything that reads it.",
      operationId: "deleteSaying",
      requestParams: { path: sayingPathParamsSchema },
      responses: {
        "204": { description: "Removed" },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Remove a saying",
      tags: TAGS,
    },
    patch: {
      description: "Replaces the words of one of the learner's sayings with what they wrote now.",
      operationId: "updateSaying",
      requestBody: {
        content: { "application/json": { schema: sayingEditSchema } },
        required: true,
      },
      requestParams: { path: sayingPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: sayingResponseSchema } },
          description: "The changed saying",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Edit a saying",
      tags: TAGS,
    },
  },
};
