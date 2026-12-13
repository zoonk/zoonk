import {
  testOutAnswerInputSchema,
  testOutScopeSchema,
} from "@zoonk/core/learner/test-out/test-out-contract";
import { z } from "zod";
import { goalPathParamsSchema, goalTestOutPathParamsSchema } from "../schemas/paths";
import {
  guestRefusalResponse,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { nothingToSkipSchema, testOutSchema } from "../schemas/test-out";
import { AUTHENTICATED_SECURITY } from "../security";

const common = { security: AUTHENTICATED_SECURITY, tags: ["Learner"] };

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
};

const sittingPath = "/goals/{goalId}/test-outs/{testOutId}";

export const testOutPaths = {
  "/goals/{goalId}/test-outs": {
    post: {
      ...common,
      description:
        "Starts a test-out of a chapter or of a language level when the learner asks for it, or goes on with their open one of the same scope. Each topic it asks about takes one quick choice and three low-guess questions. A chapter skips the topics the answers confirm. A level needs separate confirmation in reading and listening. When questions are missing, a run writes them (shared with placement, reviews and practice; for a level, also one recording) and the response is 202 with the sitting still empty; a second request joins that run. Preparing a sitting counts as small AI help once. Existing questions are free, and resuming an admitted sitting uses the same claim.",
      operationId: "startTestOut",
      requestBody: {
        content: { "application/json": { schema: testOutScopeSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...readErrors,
        "200": {
          content: {
            "application/json": { schema: z.union([testOutSchema, nothingToSkipSchema]) },
          },
          description: "The sitting with its questions, or nothingToSkip without starting one",
        },
        "202": {
          content: { "application/json": { schema: testOutSchema } },
          description: "The sitting, while a run writes its questions (`generationId`)",
          headers: z.object({
            Location: z
              .string()
              .meta({ description: "The run's status URL: GET /generations/{generationId}" }),
          }),
        },
        "402": {
          ...paymentRequiredResponse,
          description: "The learner's AI help allowance is spent",
        },
        "403": guestRefusalResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Start a test-out",
    },
  },
  [sittingPath]: {
    get: {
      ...common,
      description:
        "The sitting as saved: its questions and how many are answered, or its result once finished. Reading never finishes it: a sitting with every answer saved and no result waits for POST completions.",
      operationId: "getTestOut",
      requestParams: { path: goalTestOutPathParamsSchema },
      responses: { ...readErrors, "200": jsonResponse(testOutSchema, "The sitting") },
      summary: "Get a test-out",
    },
  },
  [`${sittingPath}/answers`]: {
    post: {
      ...common,
      description:
        "Saves the answer to the sitting's next question, without a verdict. The same answer sent again changes nothing.",
      operationId: "answerTestOut",
      requestBody: {
        content: { "application/json": { schema: testOutAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: goalTestOutPathParamsSchema },
      responses: {
        ...readErrors,
        "200": jsonResponse(testOutSchema, "The sitting with the answer counted"),
        "422": unprocessableEntityResponse,
      },
      summary: "Answer a test-out question",
    },
  },
  [`${sittingPath}/completions`]: {
    post: {
      ...common,
      description:
        "Ends the sitting with the answers it has, whether or not every question was answered: skips the lessons of each topic its answers confirm and counts it as study. Finishing again returns the same result without counting or celebrating it twice.",
      operationId: "finishTestOut",
      requestParams: { path: goalTestOutPathParamsSchema },
      responses: { ...readErrors, "200": jsonResponse(testOutSchema, "The finished sitting") },
      summary: "Finish a test-out",
    },
  },
};
