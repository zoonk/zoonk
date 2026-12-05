import {
  lessonRedraftRequestSchema,
  lessonRedraftResponseSchema,
  lessonRegenerationRequestSchema,
  lessonRegenerationResponseSchema,
} from "../schemas/lesson-regenerations";
import { lessonPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { staffApprovalResponses } from "../schemas/staff-approval";
import { AUTHENTICATED_SECURITY } from "../security";

export const lessonRegenerationPaths = {
  "/library/lessons/regenerations": {
    post: {
      description:
        "Rewrites the oldest published Library lessons whose screens a model or prompt version wrote, up to 25 per request. Each lesson leaves play until its new version passes the checks, and learners keep their answers. Staff only, and each request needs their passkey's approval of that exact filter.",
      operationId: "createLessonRegeneration",
      requestBody: {
        content: { "application/json": { schema: lessonRegenerationRequestSchema } },
        required: true,
      },
      responses: {
        "202": {
          content: { "application/json": { schema: lessonRegenerationResponseSchema } },
          description: "The lessons being rewritten",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        ...staffApprovalResponses,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Rewrite lessons by model or prompt version (admins)",
      tags: ["Library lessons"],
    },
  },
  "/library/lessons/{lessonId}/redrafts": {
    post: {
      description:
        "Writes again a shared Library lesson whose drafts were set aside, once a fix for what held them back has shipped: its held-back drafts are cleared, plans that moved on without it may plan it again, and a writing run starts. The run clears the drafts itself, so a lesson stays set aside until its run starts. Staff only, and each request needs their passkey's approval of that lesson.",
      operationId: "createLessonRedraft",
      requestBody: {
        content: { "application/json": { schema: lessonRedraftRequestSchema } },
        required: false,
      },
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "202": {
          content: { "application/json": { schema: lessonRedraftResponseSchema } },
          description: "The lesson being written",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        ...staffApprovalResponses,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Write a set-aside lesson again (admins)",
      tags: ["Library lessons"],
    },
  },
};
