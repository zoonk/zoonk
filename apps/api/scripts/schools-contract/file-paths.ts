import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ZodOpenApiPathsObject } from "zod-openapi";
import { jsonBody, notFoundResponse } from "../../src/lib/openapi/schemas/responses";
import {
  messageVoiceRequestSchema,
  papersRequestSchema,
} from "../../src/lib/schools/file-requests";
import { ANYONE_WITH_A_MESSAGE } from "./security";

function fileResponse(type: string, description: string) {
  return {
    content: { [type]: { schema: z.string().meta({ format: "binary", type: "string" }) } },
    description,
  };
}

const fileErrors = { "404": notFoundResponse };

/** What's a file. Everything else is an operation by name. */
export const schoolFilePaths: ZodOpenApiPathsObject = {
  "/schools/board-photos/{sessionId}/{name}": {
    get: {
      operationId: "openBoardPhoto",
      requestParams: { path: z.object({ name: z.string(), sessionId: uuidSchema() }) },
      responses: { "200": fileResponse("image/webp", "The photo"), ...fileErrors },
      summary: "Open a photo of what was on the board of a class",
    },
  },
  "/schools/message-files/{deliveryId}/{which}": {
    get: {
      operationId: "openMessageFile",
      requestParams: {
        path: z.object({
          deliveryId: uuidSchema(),
          which: z
            .string()
            .meta({
              description:
                "`said` for their voice, or one of the papers of their answer by its name",
            }),
        }),
      },
      responses: { "200": fileResponse("application/octet-stream", "The file"), ...fileErrors },
      summary: "Open what a family sent back",
    },
  },
  "/schools/message-voices": {
    post: {
      operationId: "voiceMessage",
      requestBody: jsonBody(messageVoiceRequestSchema),
      responses: { "200": fileResponse("audio/mpeg", "The message read aloud"), ...fileErrors },
      security: ANYONE_WITH_A_MESSAGE,
      summary: "Read a message aloud, for a phone with no voice in its language",
    },
  },
  "/schools/papers": {
    post: {
      operationId: "printPapers",
      requestBody: jsonBody(papersRequestSchema),
      responses: {
        "200": fileResponse(
          "application/pdf",
          "Report cards, class after class, or one child's with what the school shared",
        ),
        ...fileErrors,
      },
      summary: "Print report cards",
    },
  },
  "/schools/work-files/{workId}/{name}": {
    get: {
      operationId: "openWorkFile",
      requestParams: { path: z.object({ name: z.string(), workId: uuidSchema() }) },
      responses: { "200": fileResponse("application/octet-stream", "The file"), ...fileErrors },
      summary: "Open a file somebody handed in",
    },
  },
};
