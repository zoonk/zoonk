import { areaPracticeInputSchema } from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import {
  areaPracticeResponseSchema,
  goalContentResponseSchema,
  goalProgressResponseSchema,
} from "../schemas/learn-views";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const learnViewPaths = {
  "/goals/{goalId}/area-practice": {
    post: {
      description:
        "Starts a practice block on studied skills in the selected area, with up to ten questions. A repeated request returns the unfinished block.",
      operationId: "createAreaPractice",
      requestBody: { content: { "application/json": { schema: areaPracticeInputSchema } } },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "201": {
          content: { "application/json": { schema: areaPracticeResponseSchema } },
          description: "The practice block and its session",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": { ...notFoundResponse, description: "The goal or the area doesn't exist" },
        "409": {
          ...conflictResponse,
          description: `The goal is paused or finished (${studySessionErrorCodes.goalNotActive}), or no more bonus time today (${studySessionErrorCodes.extraTimeUnavailable}, details.reason says why).`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `Nothing studied in this area to practice yet. Error code: ${studySessionErrorCodes.nothingToPractice}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Practice an area",
      tags: ["Study sessions"],
    },
  },
  "/goals/{goalId}/content": {
    get: {
      description:
        "The Content tab: every skill of the goal as a study card grouped by chapter, with its state and whether it's fading, counts for the filters, today's reviews and the latest lesson summary cards.",
      operationId: "getGoalContent",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: goalContentResponseSchema } },
          description: "The goal's content",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's content",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/progress": {
    get: {
      description:
        "The Progress tab: preparation with the evidence for each part and an estimated score only after a mock exam, mastery per chapter, the skills fading now, open mistakes and this week against the last.",
      operationId: "getGoalProgress",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: goalProgressResponseSchema } },
          description: "The goal's progress",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's progress",
      tags: ["Learner"],
    },
  },
};
