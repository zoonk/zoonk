import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import {
  deferMockBodySchema,
  prepareGoalNextBodySchema,
  skipStopBodySchema,
  skippedStopSchema,
  startStopBodySchema,
  startedStopSchema,
} from "@zoonk/core/stops/stop-action-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { todayErrorCodes } from "../../today-errors";
import { goalNextPreparationSchema, stopWritingSchema } from "../schemas/goal-next";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  guestRefusalResponse,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const TAGS = ["Goal path"];

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

const notActive = `The goal is paused, completed or archived (${studySessionErrorCodes.goalNotActive})`;
const notReady = `${notActive}, or its plan isn't built yet (${todayErrorCodes.planNotReady}).`;

export const goalNextPaths = {
  "/goals/{goalId}/mock-deferrals": {
    post: {
      description:
        "Moves an unstarted full paper behind the next block of lessons. A repeated request or a paper that has started or changed returns what comes next without moving it.",
      operationId: "deferGoalMock",
      requestBody: {
        content: { "application/json": { schema: deferMockBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(goalNextSchema, "What comes next"),
        ...readErrors,
        "409": { ...conflictResponse, description: notActive },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Move a mock exam after the next block of lessons",
      tags: TAGS,
    },
  },
  "/goals/{goalId}/next": {
    get: {
      description:
        "What comes next in a goal: the stage the learner is in, the current block with its stops, the day's review, and what follows. The block is the one that holds the first stop left on the plan's path, so it stays the same across days until its stops are done or skipped. It only reads.",
      operationId: "getGoalNext",
      requestParams: { path: goalPathParamsSchema, query: studySessionTimeZoneInputSchema },
      responses: {
        "200": jsonResponse(goalNextSchema, "What comes next"),
        ...readErrors,
        "409": { ...conflictResponse, description: notReady },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get what comes next in a goal",
      tags: TAGS,
    },
  },
  "/goals/{goalId}/next/preparations": {
    post: {
      description:
        "Gets a goal's next lessons outlined and written while `getGoalNext` answers `preparing` with `writing` false. When something is already free to start, nothing is prepared and the answer is what comes next.",
      operationId: "prepareGoalNext",
      requestBody: {
        content: { "application/json": { schema: prepareGoalNextBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(goalNextSchema, "What comes next, already there"),
        "202": jsonResponse(goalNextPreparationSchema, "The next lessons are being prepared"),
        ...readErrors,
        "409": { ...conflictResponse, description: notReady },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Prepare what comes next in a goal",
      tags: TAGS,
    },
  },
  "/goals/{goalId}/stop-skips": {
    post: {
      description:
        "Skips a stop, anywhere on the plan's path. A skipped lesson leaves the plan's numbers and waits under the plan's `skipped` rows, where `POST /goals/{goalId}/plan/additions` brings it back; a skipped fight, call or practice can still be played from the plan.",
      operationId: "skipGoalStop",
      requestBody: {
        content: { "application/json": { schema: skipStopBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(
          skippedStopSchema,
          "The stop is skipped, or what it was part of changed",
        ),
        ...readErrors,
        "409": { ...conflictResponse, description: `${notActive}.` },
        "422": {
          ...unprocessableEntityResponse,
          description: `The stop can't be skipped (its \`canSkip\` is false). Error code: ${studySessionErrorCodes.notSkippable}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Skip a stop",
      tags: TAGS,
    },
  },
  "/goals/{goalId}/stops": {
    post: {
      description:
        "Starts a stop, the current block's or any other on the plan's path, or the day's review, and answers which screen opens it. A stop under way goes on where it was. When its content isn't written, nothing starts or counts: the answer is 202 with the run writing it, and the same request starts the stop once that run ends.",
      operationId: "startGoalStop",
      requestBody: {
        content: { "application/json": { schema: startStopBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(startedStopSchema, "The stop started, or what it was part of changed"),
        "202": jsonResponse(stopWritingSchema, "Its content is being written"),
        ...readErrors,
        "402": {
          ...paymentRequiredResponse,
          description: `The free plan's lessons are used up (\`USAGE_LIMIT_REACHED\`), or the stop comes with Plus (${studySessionErrorCodes.plusRequired})`,
        },
        "403": guestRefusalResponse,
        "409": {
          ...conflictResponse,
          description: `${notActive}, a written test needs an exam choice first (\`EXAM_CHOICE_REQUIRED\` with \`details.choiceGroups\`), the stop has no questions and none could be written (${studySessionErrorCodes.questionsNeeded}), so it stays due, or the lesson was just withdrawn (${LESSON_PLAYER_ERROR_CODES.lessonSetAside}): what comes next no longer holds it.`,
        },
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Start a stop",
      tags: TAGS,
    },
  },
};
