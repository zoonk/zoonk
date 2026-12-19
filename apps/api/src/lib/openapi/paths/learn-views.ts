import { areaPracticeInputSchema } from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { areaPracticeResponseSchema, goalProgressResponseSchema } from "../schemas/learn-views";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonResponse,
} from "../schemas/responses";

export const learnViewPaths = {
  "/goals/{goalId}/area-practice": {
    post: {
      description:
        "Starts a practice block on studied skills in the selected area, with up to ten questions. A repeated request returns the unfinished block.",
      operationId: "createAreaPractice",
      requestBody: { content: { "application/json": { schema: areaPracticeInputSchema } } },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "201": jsonResponse(areaPracticeResponseSchema, "The practice block and its session"),
        ...authenticatedErrors,
        "404": errorResponse("The goal or the area doesn't exist"),
        "409": errorResponse(
          `The goal is paused or finished (${studySessionErrorCodes.goalNotActive}).`,
        ),
        "422": errorResponse(
          `Nothing studied in this area to practice yet. Error code: ${studySessionErrorCodes.nothingToPractice}.`,
        ),
      },
      summary: "Practice an area",
      tags: ["Study sessions"],
    },
  },
  "/goals/{goalId}/progress": {
    get: {
      description:
        "The Progress tab: preparation with the evidence for each part and an estimated score only after a mock exam, mastery per chapter, the skills fading now, open mistakes and this week against the last.",
      operationId: "getGoalProgress",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(goalProgressResponseSchema, "The goal's progress"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a goal's progress",
      tags: ["Learner"],
    },
  },
};
