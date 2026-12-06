import { lessonStepCheckResultSchema } from "@zoonk/core/lesson-player/contract";
import { sayItListeningInputSchema } from "@zoonk/core/sessions/say-it-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studyBlockPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export function studySayItAnswerOperations(tags: string[]) {
  return {
    post: {
      description: `Checks the answer to an active block's say-it on its listening screen (\`sayIt.lesson.step.listening\`), in place of saying it out loud. It uses no help and is the say-it's one answer, recorded as learning like the block's questions.`,
      operationId: "createStudySayItAnswer",
      requestBody: {
        content: { "application/json": { schema: sayItListeningInputSchema } },
        required: true,
      },
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(lessonStepCheckResultSchema, "The verdict"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `Already answered or block not started. Error codes: ${studySessionErrorCodes.alreadyAnswered}, ${studySessionErrorCodes.blockNotActive}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `The answer isn't one to the say-it's listening screen. Error code: ${studySessionErrorCodes.invalidItem}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a say-it by listening",
      tags,
    },
  };
}
