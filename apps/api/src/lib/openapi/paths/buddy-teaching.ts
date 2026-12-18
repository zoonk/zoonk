import { learnedSuggestionSchema } from "@zoonk/core/lesson-questions/contract";
import {
  teachingChangeAnswerSchema,
  teachingChangeDecisionInputSchema,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { libraryStepPathParamsSchema, teachingChangePathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

/** What the buddy changes in how a goal's lessons teach, and the suggestion it learns. */
export const buddyTeachingPaths = {
  "/library/steps/{stepId}/learned-suggestion": {
    get: {
      description:
        "The fourth question to suggest on a lesson screen, in place of the comparison: the kind of question the learner typed in 3 of their last 10 typed questions, asked in at least 2 lessons, while their memory is on; otherwise the kind at least 10 people asked on this kind of screen, when it's a fifth of the questions asked there. Null when neither applies. An unchanged tap uses `suggestion` set to `personal` with the returned `question`. Edited questions omit `suggestion`.",
      operationId: "getLearnedTutorSuggestion",
      requestParams: { path: libraryStepPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: learnedSuggestionSchema.nullable() } },
          description: "The learned suggestion, or null",
        },
        "400": validationErrorResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a lesson screen's learned suggestion",
      tags: ["Lessons"],
    },
  },
  "/teaching-changes/{changeId}/decisions": {
    post: {
      description:
        "Applies or undoes a change to how the goal's lessons teach that the buddy proposed. Apply keeps the learner's sentence (`text`) for the goal, which the goal's lesson settings then follow, and applies the question's plan change with it when `reach` has `plan` (only when `quote` is still current: otherwise nothing is applied and `planChange` comes back proposed with its new quote). Undo takes back the sentence and its applied plan change together. Answering a change already answered changes nothing. 409 while the screen's drawing is still being made or when the plan can no longer be undone. In either case nothing changes.",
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
