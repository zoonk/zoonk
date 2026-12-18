import {
  presentationRequestSchema,
  presentationSchema,
} from "@zoonk/core/library/presentations/contract";
import { goalPathParamsSchema, lessonPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const presentationPathSchema = goalPathParamsSchema.extend(lessonPathParamsSchema.shape);
const operation = {
  requestParams: { path: presentationPathSchema },
  responses: {
    "200": {
      content: { "application/json": { schema: presentationSchema } },
      description:
        "Checked forms and public-world example for this screen revision. A refused or invalid drawing leaves the ready forms intact.",
    },
    "400": validationErrorResponse,
    "401": unauthorizedResponse,
    "404": notFoundResponse,
  },
  security: AUTHENTICATED_SECURITY,
  tags: ["Library lessons"],
};
export const lessonPresentationPaths = {
  "/goals/{goalId}/lessons/{lessonId}/presentation": {
    get: {
      ...operation,
      operationId: "getLessonPresentation",
      summary: "Read the ready views of a lesson for a goal",
    },
    post: {
      ...operation,
      operationId: "changeLessonPresentation",
      requestBody: {
        content: { "application/json": { schema: presentationRequestSchema } },
        required: true,
      },
      summary: "Prepare a missing form or record a flip to a ready form",
    },
  },
};
