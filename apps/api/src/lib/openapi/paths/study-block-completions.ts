import { studyBlockCompletionSchema } from "@zoonk/core/sessions/completion-contract";
import { completionStorySchema } from "@zoonk/core/sessions/completion-story-contract";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { studyClientFeaturesParams } from "../../study-client-features";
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

export function studyBlockCompletionOperations(tags: string[]) {
  return {
    get: {
      operationId: "getStudyBlockStory",
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(completionStorySchema, "The settled block's story"),
        ...readErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Read a settled study block story",
      tags,
    },
    post: {
      description:
        "Finishes a block and returns its completion moment: Brain Power (with the full 50-point bonus for finishing every offered mission when it just paid), the session bar, achievable missions, a checkpoint's result with each right answer and why, when a lesson comes back, and milestones earned. One, two or three offered missions earn the same completion bonus; zero missions earn none. Learn blocks finish once their lesson was finished in the lesson player. Finishing a finished block again (a retry after a lost response) returns its moment again, paying nothing twice. A mind map review credits focus time and no Brain Power. Without the map-review feature token, a map block is skipped without credit.",
      operationId: "createStudyBlockCompletion",
      requestBody: {
        content: { "application/json": { schema: studySessionTimeZoneInputSchema } },
        required: true,
      },
      requestParams: { path: studyBlockPathParamsSchema, ...studyClientFeaturesParams },
      responses: {
        "200": jsonResponse(studyBlockCompletionSchema, "The block's completion moment"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `Skipped, or finished by another request at the same moment, or the lesson isn't finished yet. Error codes: ${studySessionErrorCodes.blockFinished}, ${studySessionErrorCodes.lessonNotFinished}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `Nothing answered yet, or a checkpoint with unanswered questions (a boss finishes once its duel is decided: its right answers reach its pass mark, or its misses leave too few questions to reach it, the rest unasked). Error codes: ${studySessionErrorCodes.noAnswers}, ${studySessionErrorCodes.unanswered}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Finish a study block",
      tags,
    },
  } as const;
}
