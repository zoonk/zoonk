import {
  teachingChangeAnswerSchema,
  teachingChangeDecisionInputSchema,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { teachingChangePathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const buddyTeachingPaths = {
  "/teaching-changes/{changeId}/decisions": {
    post: {
      description:
        "Apply keeps the requested drawing on its screen and the learner’s sentence for this goal. Undo removes both. A repeated answer leaves the change as it is. A missing or unfinished drawing cannot be applied.",
      operationId: "decideTeachingChange",
      requestBody: {
        content: { "application/json": { schema: teachingChangeDecisionInputSchema } },
        required: true,
      },
      requestParams: { path: teachingChangePathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: teachingChangeAnswerSchema } },
          description: "The change as it stands after the answer",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Apply or undo a teaching change",
      tags: ["Lessons"],
    },
  },
};
