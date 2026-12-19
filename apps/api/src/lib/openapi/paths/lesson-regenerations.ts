import {
  lessonRedraftRequestSchema,
  lessonRedraftResponseSchema,
  lessonRegenerationRequestSchema,
  lessonRegenerationResponseSchema,
} from "../schemas/lesson-regenerations";
import { lessonPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";
import { staffApprovalResponses } from "../schemas/staff-approval";

export const lessonRegenerationPaths = {
  "/library/lessons/regenerations": {
    post: {
      description:
        "Rewrites the oldest published Library lessons whose screens a model or prompt version wrote, up to 25 per request. Each lesson leaves play until its new version passes the checks, and learners keep their answers. Staff only, and each request needs their passkey's approval of that exact filter.",
      operationId: "createLessonRegeneration",
      requestBody: jsonBody(lessonRegenerationRequestSchema),
      responses: {
        "202": jsonResponse(lessonRegenerationResponseSchema, "The lessons being rewritten"),
        ...authenticatedErrors,
        ...staffApprovalResponses,
      },
      summary: "Rewrite lessons by model or prompt version (admins)",
    },
  },
  "/library/lessons/{lessonId}/redrafts": {
    post: {
      description:
        "Writes again a shared Library lesson whose drafts were set aside, once a fix for what held them back has shipped: its held-back drafts are cleared, plans that moved on without it may plan it again, and a writing run starts. The run clears the drafts itself, so a lesson stays set aside until its run starts. Staff only, and each request needs their passkey's approval of that lesson.",
      operationId: "createLessonRedraft",
      requestBody: jsonBody(lessonRedraftRequestSchema, false),
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "202": jsonResponse(lessonRedraftResponseSchema, "The lesson being written"),
        ...authenticatedResourceErrors,
        ...staffApprovalResponses,
      },
      summary: "Write a set-aside lesson again (admins)",
    },
  },
};
