import { languageCheckpointCallSchema } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import {
  studyBlockStartInputSchema,
  studySessionTimeZoneInputSchema,
} from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import {
  challengeGenerationSchema,
  challengeStartResponseSchema,
} from "../schemas/challenge-actions";
import { challengeResponseSchema, checkpointResponseSchema } from "../schemas/checkpoints";
import { challengePathParamsSchema, checkpointPathParamsSchema } from "../schemas/paths";
import {
  acceptedResponse,
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  forbiddenResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
} from "../schemas/responses";

export const checkpointPaths = {
  "/challenges/{planItemId}": {
    get: {
      description:
        "Returns a challenge by its plan item, with what it tests, what it earns and whether it is ready. It can start at any time, whatever is left before it. A lost fight can be replayed immediately.",
      operationId: "getChallenge",
      requestParams: { path: challengePathParamsSchema, query: studySessionTimeZoneInputSchema },
      responses: {
        "200": jsonResponse(challengeResponseSchema, "The challenge"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a challenge",
      tags: ["Study sessions"],
    },
  },
  "/challenges/{planItemId}/generations": {
    post: {
      description:
        "Writes the questions a challenge still lacks when the learner starts it (never on a screen view): `ready` when the bank holds enough, otherwise a run writes what it lacks on the skills it asks with the fewest (shared with every learner of those skills, and with reviews and practice) and answers 202; a run already writing them is joined. Follow the run's stream until it ends (`challengeQuestionsReady`, or an error when no question could be written), then start the challenge again with `afterWriting`. Each start counts as small AI help, so a refusal is `SLOW_DOWN` or `USAGE_LIMIT_REACHED`. A challenge the learner's plan leaves to Plus (a language unit's call on Free) answers 402 `PLUS_REQUIRED` and nothing is written.",
      operationId: "createChallengeGeneration",
      requestParams: { path: challengePathParamsSchema },
      responses: {
        "200": jsonResponse(challengeGenerationSchema, "The challenge has its questions"),
        "202": acceptedResponse(challengeGenerationSchema, "A run is writing the questions"),
        ...authenticatedErrors,
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "404": notFoundResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Write a challenge's questions",
      tags: ["Study sessions"],
    },
  },
  "/challenges/{planItemId}/starts": {
    post: {
      description:
        "Starts or resumes a challenge, however many of its lessons are left. A lost fight can start again immediately. The response names the block where the challenge is played.",
      operationId: "startChallenge",
      requestBody: jsonBody(studyBlockStartInputSchema),
      requestParams: { path: challengePathParamsSchema },
      responses: {
        "200": jsonResponse(challengeStartResponseSchema, "Where it's played"),
        ...authenticatedErrors,
        "402": errorResponse(
          `The learner's plan leaves it to Plus (\`status\` \`plusRequired\` on the challenge): a language unit's call on Free, or one not opened today after Plus lapses. Error code: ${studySessionErrorCodes.plusRequired}.`,
        ),
        "403": forbiddenResponse,
        "404": notFoundResponse,
        "409": errorResponse(
          `The challenge was completed, or its questions are being written (error code ${studySessionErrorCodes.questionsNeeded}).`,
        ),
      },
      summary: "Start a challenge",
      tags: ["Study sessions"],
    },
  },
  "/checkpoints/{blockId}": {
    get: {
      description:
        "Returns the checkpoint questions, pass mark, and result when available. A lost fight on a path can be replayed immediately.",
      operationId: "getCheckpoint",
      requestParams: { path: checkpointPathParamsSchema },
      responses: {
        "200": jsonResponse(checkpointResponseSchema, "The checkpoint"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a checkpoint",
      tags: ["Study sessions"],
    },
  },
  "/checkpoints/{blockId}/language-call": {
    get: {
      description:
        "Returns a language checkpoint’s call, introduction, or writing status. Starting a call is a separate request.",
      operationId: "getLanguageCheckpointCall",
      requestParams: { path: checkpointPathParamsSchema },
      responses: {
        "200": jsonResponse(languageCheckpointCallSchema, "Where the call stands"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a language checkpoint's call",
      tags: ["Language"],
    },
  },
};
