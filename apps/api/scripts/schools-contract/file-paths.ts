import { boardSchema } from "@zoonk/core/schools/room/board";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ZodOpenApiPathsObject } from "zod-openapi";
import { jsonBody, jsonResponse, notFoundResponse } from "../../src/lib/openapi/schemas/responses";
import {
  boardQuerySchema,
  diariesRequestSchema,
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

/** What's a file, or is asked for every second. Everything else is an operation by name. */
export const schoolFilePaths: ZodOpenApiPathsObject = {
  "/schools/boards/{code}": {
    get: {
      operationId: "followBoard",
      requestParams: { path: z.object({ code: z.string() }), query: boardQuerySchema },
      responses: {
        "200": jsonResponse(
          z.object({
            data: z
              .object({
                board: boardSchema
                  .nullable()
                  .meta({ description: "Null while the teacher has nothing on it" }),
                className: z.string(),
              })
              .meta({ id: "FollowedBoard" }),
          }),
          "What the class has on its board now",
        ),
        "204": { description: "Still the same turn" },
        ...fileErrors,
      },
      security: [],
      summary: "Follow a class's board by its code",
    },
  },
  "/schools/diaries": {
    post: {
      operationId: "printDiaries",
      requestBody: jsonBody(diariesRequestSchema),
      responses: {
        "200": fileResponse("application/pdf", "Class diaries, class after class"),
        ...fileErrors,
      },
      summary: "Print class diaries",
    },
  },
  "/schools/message-files/{deliveryId}/{which}": {
    get: {
      operationId: "openMessageFile",
      requestParams: {
        path: z.object({ deliveryId: uuidSchema(), which: z.enum(["file", "said", "voice"]) }),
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
