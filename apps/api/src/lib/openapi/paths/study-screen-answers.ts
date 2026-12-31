import { lessonStepCheckResultSchema } from "@zoonk/core/lesson-player/contract";
import { blockScreenAnswerInputSchema } from "@zoonk/core/sessions/block-screen-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studyBlockPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";
import { studyAnswerConflictResponse } from "../schemas/study-answer-responses";

export const studyScreenAnswerOperations = {
  post: {
    description:
      "Answers a question of an active block on the lesson screen that takes its place (`screen`). It is the question's one answer, recorded as learning, and moves the learned words the screen has the learner come up with. One nobody could check (`checked` false) counts neither way: nothing is saved, the question stays unanswered, and the learner goes on to the next. A recording of a speaking screen goes to `POST /steps/{stepId}/spoken-answers` with `blockId` and `studySessionId` instead.",
    operationId: "createStudyScreenAnswer",
    requestBody: jsonBody(blockScreenAnswerInputSchema),
    requestParams: { path: studyBlockPathParamsSchema },
    responses: {
      "200": jsonResponse(lessonStepCheckResultSchema, "The verdict"),
      ...authenticatedResourceErrors,
      "409": studyAnswerConflictResponse,
      "422": errorResponse(
        `The answer isn't one to the question's screen. Error code: ${studySessionErrorCodes.invalidItem}.`,
      ),
      "503": errorResponse(
        "The same answer is still being checked (`ANSWER_PENDING`). Resend it after `Retry-After`.",
      ),
    },
    summary: "Answer a question on its lesson screen",
  },
};
