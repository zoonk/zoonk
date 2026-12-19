import {
  teachingChangeAnswerSchema,
  teachingChangeDecisionInputSchema,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { teachingChangePathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  conflictResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";

export const buddyTeachingPaths = {
  "/teaching-changes/{changeId}/decisions": {
    post: {
      description:
        "Apply keeps the requested drawing on its screen and the learner’s sentence for this goal. Undo removes both. A repeated answer leaves the change as it is. A missing or unfinished drawing cannot be applied.",
      operationId: "decideTeachingChange",
      requestBody: jsonBody(teachingChangeDecisionInputSchema),
      requestParams: { path: teachingChangePathParamsSchema },
      responses: {
        "200": jsonResponse(teachingChangeAnswerSchema, "The change as it stands after the answer"),
        ...authenticatedResourceErrors,
        "409": conflictResponse,
      },
      summary: "Apply or undo a teaching change",
    },
  },
};
