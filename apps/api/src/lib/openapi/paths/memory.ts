import {
  memoryFactUpdateSchema,
  memoryInsightAnswerSchema,
  memoryInsightQuerySchema,
  memorySettingsUpdateSchema,
  memoryUndoInputSchema,
} from "@zoonk/core/memory/memory-contract";
import { memoryErrorCodes } from "../../memory-error-codes";
import {
  currentMemoryInsightResponseSchema,
  memoryChangeReversalSchema,
  memoryFactDeletionSchema,
  memoryFactResponseSchema,
  memoryInsightResultSchema,
  memoryResponseSchema,
  memorySettingsResponseSchema,
} from "../schemas/memory";
import { memoryFactPathParamsSchema, memoryInsightPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

export const memoryPaths = {
  "/me/memory": {
    get: {
      description:
        "Every active fact Zoonk remembers about the learner, newest first, with the memory switch.",
      operationId: "getCurrentUserMemory",
      responses: {
        "200": jsonResponse(memoryResponseSchema, "The learner's memory"),
        "401": unauthorizedResponse,
      },
      summary: "Get the current learner's memory",
    },
    patch: {
      description:
        "Turns memory off or on. Off, Zoonk learns no new facts and no task reads them; the facts stay listed.",
      operationId: "updateCurrentUserMemorySettings",
      requestBody: jsonBody(memorySettingsUpdateSchema),
      responses: {
        "200": jsonResponse(memorySettingsResponseSchema, "The memory switch"),
        ...authenticatedErrors,
      },
      summary: "Turn the current learner's memory on or off",
    },
  },
  "/me/memory/change-reversals": {
    post: {
      description:
        'Undoes the changes a "Memory updated" notice or a deletion returned: an added fact is taken back, a replaced fact returns in place of the new one, and a deleted fact returns with the facts it had replaced. All changes are undone or none are.',
      operationId: "createMemoryChangeReversal",
      requestBody: jsonBody(memoryUndoInputSchema),
      responses: {
        "200": jsonResponse(memoryChangeReversalSchema, "What the undo took back and brought back"),
        ...authenticatedErrors,
        "409": errorResponse(
          `A change was already undone or has changed since. Error code: ${memoryErrorCodes.changeAlreadyUndone}.`,
        ),
      },
      summary: "Undo memory changes",
    },
  },
  "/me/memory/facts/{factId}": {
    delete: {
      description:
        "Deletes a fact together with the facts it replaced. Zoonk stops using it right away, and the returned change can be undone for 30 days.",
      operationId: "deleteMemoryFact",
      requestParams: { path: memoryFactPathParamsSchema },
      responses: {
        "200": jsonResponse(
          memoryFactDeletionSchema,
          "The deletion, as a change that can be undone",
        ),
        ...authenticatedResourceErrors,
      },
      summary: "Delete a memory fact",
    },
    post: {
      description:
        "Saves the learner's correction of a fact in place; the old wording isn't kept. The fact then counts as something the learner said. A corrected statement is checked for sensitive details after the response.",
      operationId: "updateMemoryFact",
      requestBody: jsonBody(memoryFactUpdateSchema),
      requestParams: { path: memoryFactPathParamsSchema },
      responses: {
        "200": jsonResponse(memoryFactResponseSchema, "The corrected fact"),
        ...authenticatedResourceErrors,
      },
      summary: "Correct a memory fact",
    },
  },
  "/me/memory/insights/current": {
    get: {
      description:
        "The study tip from the learner's recent answers that Today shows after a session, until the learner answers it. At most one a day; null when there is none.",
      operationId: "getCurrentMemoryInsight",
      requestParams: { query: memoryInsightQuerySchema },
      responses: {
        "200": jsonResponse(currentMemoryInsightResponseSchema, "The current insight, or null"),
        ...authenticatedErrors,
      },
      summary: "Get the current memory insight",
    },
  },
  "/me/memory/insights/{insightId}": {
    patch: {
      description: "Accepts or dismisses an insight.",
      operationId: "answerMemoryInsight",
      requestBody: jsonBody(memoryInsightAnswerSchema),
      requestParams: { path: memoryInsightPathParamsSchema },
      responses: {
        "200": jsonResponse(memoryInsightResultSchema, "The answered insight"),
        ...authenticatedResourceErrors,
        "409": errorResponse(
          `The insight was already answered. Error code: ${memoryErrorCodes.insightAlreadyAnswered}.`,
        ),
      },
      summary: "Answer a memory insight",
    },
  },
};
