import { studyBlockCompletionSchema } from "@zoonk/core/sessions/completion-contract";
import { completionStorySchema } from "@zoonk/core/sessions/completion-story-contract";
import {
  studyBlockCompletionInputSchema,
  studySessionTimeZoneInputSchema,
} from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studyBlockPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";

export const studyBlockCompletionOperations = {
  get: {
    operationId: "getStudyBlockStory",
    requestParams: { path: studyBlockPathParamsSchema, query: studySessionTimeZoneInputSchema },
    responses: {
      "200": jsonResponse(completionStorySchema, "The settled block's story"),
      ...authenticatedResourceErrors,
    },
    summary: "Read a settled study block story",
  },
  post: {
    description:
      "Finishes the block and returns its result and story. Replaying a completion preserves the saved result without paying again.",
    operationId: "createStudyBlockCompletion",
    requestBody: jsonBody(studyBlockCompletionInputSchema),
    requestParams: { path: studyBlockPathParamsSchema },
    responses: {
      "200": jsonResponse(studyBlockCompletionSchema, "The block's completion moment"),
      ...authenticatedResourceErrors,
      "409": errorResponse(
        `Skipped, or finished by another request at the same moment, or the lesson isn't finished yet. Error codes: ${studySessionErrorCodes.blockFinished}, ${studySessionErrorCodes.lessonNotFinished}.`,
      ),
      "422": errorResponse(
        `Nothing answered yet, or a checkpoint with unanswered questions (a boss finishes once its duel is decided: its right answers reach its pass mark, or its misses leave too few questions to reach it, the rest unasked). Error codes: ${studySessionErrorCodes.noAnswers}, ${studySessionErrorCodes.unanswered}.`,
      ),
    },
    summary: "Finish a study block",
  },
} as const;
