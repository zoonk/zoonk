import {
  lessonRegenerationRequestSchema,
  lessonRegenerationResponseSchema,
} from "../schemas/lesson-regenerations";
import { unauthorizedResponse, validationErrorResponse } from "../schemas/responses";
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
};
