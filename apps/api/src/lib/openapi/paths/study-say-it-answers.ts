import { lessonStepCheckResultSchema } from "@zoonk/core/lesson-player/contract";
import { sayItListeningInputSchema } from "@zoonk/core/sessions/say-it-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studyBlockPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";
import { studyAnswerConflictResponse } from "../schemas/study-answer-responses";

export const studySayItAnswerOperations = {
  post: {
    description: `Checks the answer to an active block's say-it on its listening screen (\`sayIt.lesson.step.listening\`), in place of saying it out loud. It uses no help and is the say-it's one answer, recorded as learning like the block's questions.`,
    operationId: "createStudySayItAnswer",
    requestBody: jsonBody(sayItListeningInputSchema),
    requestParams: { path: studyBlockPathParamsSchema },
    responses: {
      "200": jsonResponse(lessonStepCheckResultSchema, "The verdict"),
      ...authenticatedResourceErrors,
      "409": studyAnswerConflictResponse,
      "422": errorResponse(
        `The answer isn't one to the say-it's listening screen. Error code: ${studySessionErrorCodes.invalidItem}.`,
      ),
    },
    summary: "Answer a say-it by listening",
  },
};
