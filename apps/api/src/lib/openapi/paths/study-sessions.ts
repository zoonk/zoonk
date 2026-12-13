import { studyAnswerInputSchema } from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studyBlockPathParamsSchema } from "../schemas/paths";
import {
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { studyAnswerConflictResponse } from "../schemas/study-answer-responses";
import {
  studyAnswerFeedbackResponseSchema,
  studyBlockDetailResponseSchema,
} from "../schemas/study-sessions";
import { AUTHENTICATED_SECURITY } from "../security";
import { studyBlockCompletionOperations } from "./study-block-completions";
import { studySayItAnswerOperations } from "./study-say-it-answers";

const TAGS = ["Study sessions"];

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const studySessionPaths = {
  "/study-sessions/{sessionId}/blocks/{blockId}": {
    get: {
      description:
        "A question block's questions without their answers: capsules with the learner's last answer (the time machine), mistake drills, practice and checkpoint questions, and which were answered already. Checkpoints have no hints.",
      operationId: "getStudyBlock",
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(studyBlockDetailResponseSchema, "The block and its questions"),
        ...readErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a study block",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}/answers": {
    post: {
      description: `Grades one answer and records it as learning (memory, mistakes notebook, fixes). A checkpoint says right or wrong without the answer until it ends.`,
      operationId: "createStudyAnswer",
      requestBody: {
        content: { "application/json": { schema: studyAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(
          studyAnswerFeedbackResponseSchema,
          "Feedback, Hyperdrive and a pause suggestion",
        ),
        ...readErrors,
        "409": studyAnswerConflictResponse,
        "422": {
          ...unprocessableEntityResponse,
          description: `The question isn't in the block. Error code: ${studySessionErrorCodes.invalidItem}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a study question",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}/completions": studyBlockCompletionOperations(TAGS),
  "/study-sessions/{sessionId}/blocks/{blockId}/say-it-answers": studySayItAnswerOperations(TAGS),
};
