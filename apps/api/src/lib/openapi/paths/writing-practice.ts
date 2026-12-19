import {
  saveWritingDraftSchema,
  writingBlockInputSchema,
  writingDraftSchema,
  writingStartInputSchema,
  writingStartSchema,
} from "@zoonk/core/exams/essays/writing-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { essayPathParamsSchema, goalPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  conflictResponse,
  errorResponse,
  forbiddenResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";

const tags = ["Exams"];

export const writingPracticePaths = {
  "/essays/{blockId}/draft": {
    put: {
      operationId: "saveWritingDraft",
      requestBody: jsonBody(saveWritingDraftSchema),
      requestParams: { path: essayPathParamsSchema },
      responses: {
        "200": jsonResponse(writingDraftSchema, "The saved draft and its new revision"),
        "409": jsonResponse(
          z.union([writingDraftSchema, conflictResponse.content["application/json"].schema]),
          "The current draft on a revision conflict, or an error if the answer was already submitted",
        ),
        ...authenticatedResourceErrors,
      },
      summary: "Save a writing draft",
      tags,
    },
  },
  "/essays/{blockId}/starts": {
    post: {
      operationId: "startWriting",
      requestBody: jsonBody(writingStartInputSchema),
      requestParams: { path: essayPathParamsSchema },
      responses: {
        "200": jsonResponse(writingStartSchema, "The admission for this answer"),
        "202": jsonResponse(writingStartSchema, "The requested prompt is being written"),
        "403": forbiddenResponse,
        "409": errorResponse("The writing block or rewrite is unavailable"),
        "429": jsonResponse(writingStartSchema, "The day this extra writing allowance returns"),
        ...authenticatedResourceErrors,
      },
      summary: "Start or resume a writing block",
      tags,
    },
  },
  "/goals/{goalId}/writing-blocks": {
    post: {
      operationId: "createWritingBlock",
      requestBody: jsonBody(writingBlockInputSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: z.object({ blockId: uuidSchema() }) } },
          description: "The unfinished block for the requested writing task",
        },
        "409": conflictResponse,
        ...authenticatedResourceErrors,
      },
      summary: "Get or create an extra writing block",
      tags,
    },
  },
};
